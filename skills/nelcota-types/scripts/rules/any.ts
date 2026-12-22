// `any` from outside (a response, JSON.parse, a storage read) handed to code that states a real type.
// Reported where it enters: a declared variable, an assignment, an object/array literal, a return, an argument or `satisfies`.
// Casts are left to casts.ts.

import type { AstNode, TypeInfo } from '../engine/engine.types.ts'
import { draft, is, isConcrete, originOf, quote, textOf, unwrap, type Context } from './context.ts'

const ASSET = /^['"`][^'"`]*\.(?:png|jpe?g|webp|avif|gif|svg|bmp|ico|mp3|mp4|webm|wav|ttf|otf|woff2?|lottie)['"`]$/i
const ASSIGN_OPERATORS = new Set(['=', '??=', '||=', '&&='])
const EITHER_OPERATORS = new Set(['||', '??'])
const LAST_OPERATORS = new Set(['&&', ','])

// `require('./logo.png')` in React Native and bundlers: a handle to a file, typed any by design, not data to check.
const isAssetRequire = <N extends AstNode>(context: Context<N>, call: N) => {
  const callee = context.engine.field(call, 'expression')
  const [first] = context.engine.items(call, 'arguments')

  return callee !== null && first !== undefined && textOf(context, callee) === 'require' && ASSET.test(textOf(context, first))
}

// The value is any (or a Promise of any) and comes from a call: where unchecked data enters. An any variable read
// later is the same value again, so only the call is reported.
const isAnyFromCall = <N extends AstNode>(context: Context<N>, node: N) => {
  const inner = unwrap(context, node)

  return is(context, inner, 'CallExpression') && !isAssetRequire(context, inner) && context.engine.typeOf(node)?.carriesAny === true
}

const present = <T>(nodes: (T | null)[]) => nodes.filter((node) => node !== null)

// The expressions this one may hand over as its value: both branches of `a ? b : c`, both sides of `a ?? b`.
const outcomesOf = <N extends AstNode>(context: Context<N>, node: N): N[] => {
  const inner = unwrap(context, node)

  const field = (name: string) => context.engine.field(inner, name)

  if (is(context, inner, 'ConditionalExpression')) return present([field('whenTrue'), field('whenFalse')])

  if (!is(context, inner, 'BinaryExpression')) return []


  const operator = field('operatorToken')
  const sign = operator === null ? '' : textOf(context, operator)

  if (EITHER_OPERATORS.has(sign)) return present([field('left'), field('right')])

  return LAST_OPERATORS.has(sign) ? present([field('right')]) : []
}

// Every call that may give this value while it is any: the value itself, or the ones in its branches.
const anyCallsIn = <N extends AstNode>(context: Context<N>, node: N): N[] => {
  if (isAnyFromCall(context, node)) return [node]


  return outcomesOf(context, node).flatMap((outcome) => anyCallsIn(context, outcome))
}

const reportPromise = <N extends AstNode>(context: Context<N>, node: N, claim: string) => {
  const origin = originOf(context, node)

  const type = context.engine.typeOf(node)?.text ?? 'any'

  context.report(draft('unchecked-any', context.engine.start(node), `${origin} is \`${type}\`: ${claim} is a promise nothing checks`, origin))
}

const reportInferred = <N extends AstNode>(context: Context<N>, name: N, initializer: N) => {
  const origin = originOf(context, initializer)
  const type = context.engine.typeOf(initializer)?.text ?? 'any'

  context.report(draft('any-inferred', context.engine.start(name), `${quote(context, name)} is \`${type}\` (from ${origin}): nothing that reads it is checked`, origin))
}

// Each unchecked call in the value, handed to a place whose type the code states.
const reportCalls = <N extends AstNode>(context: Context<N>, value: N, expected: TypeInfo | null, claim: (type: string) => string) => {
  if (!isConcrete(expected)) return


  for (const call of anyCallsIn(context, value)) reportPromise(context, call, claim(expected.text))
}

export const visitVariable = <N extends AstNode>(context: Context<N>, node: N) => {
  const initializer = context.engine.field(node, 'initializer')
  const name = context.engine.field(node, 'name')

  if (initializer === null || name === null) return


  const annotation = context.engine.field(node, 'type')

  if (annotation !== null) {
    reportCalls(context, initializer, context.engine.typeOf(annotation), () => `\`${quote(context, name)}: ${quote(context, annotation)}\``)

    return
  }

  const [call] = anyCallsIn(context, initializer)

  if (call !== undefined) reportInferred(context, name, call)
}

export const visitAssignment = <N extends AstNode>(context: Context<N>, node: N) => {
  const operator = context.engine.field(node, 'operatorToken')
  const left = context.engine.field(node, 'left')
  const right = context.engine.field(node, 'right')

  if (operator === null || left === null || right === null || !ASSIGN_OPERATORS.has(textOf(context, operator))) return


  reportCalls(context, right, context.engine.typeOf(left), (type) => `assigning it to \`${quote(context, left)}: ${type}\``)
}

export const visitPropertyAssignment = <N extends AstNode>(context: Context<N>, node: N) => {
  const initializer = context.engine.field(node, 'initializer')
  const name = context.engine.field(node, 'name')

  if (initializer === null || name === null) return


  const [call] = anyCallsIn(context, initializer)

  if (call === undefined) return


  const expected = context.engine.contextualTypeOf(initializer)

  if (expected === null) {
    reportInferred(context, name, call)

    return
  }

  reportCalls(context, initializer, expected, (type) => `putting it in \`${quote(context, name)}: ${type}\``)
}

export const visitArray = <N extends AstNode>(context: Context<N>, node: N) => {
  for (const element of context.engine.items(node, 'elements')) {
    reportCalls(context, element, context.engine.contextualTypeOf(element), (type) => `putting it in an element typed \`${type}\``)
  }
}

export const visitSatisfies = <N extends AstNode>(context: Context<N>, node: N) => {
  const value = context.engine.field(node, 'expression')
  const target = context.engine.field(node, 'type')

  if (value === null || target === null) return


  reportCalls(context, value, context.engine.typeOf(target), () => `checking it with \`satisfies ${quote(context, target)}\``)
}

// A returned value, or an arrow function's expression body, checked against the return type the function declares.
const judgeReturned = <N extends AstNode>(context: Context<N>, value: N) =>
  reportCalls(context, value, context.engine.contextualTypeOf(value), (type) => `returning it as \`${type}\``)

export const visitReturn = <N extends AstNode>(context: Context<N>, node: N) => {
  const value = context.engine.field(node, 'expression')

  if (value !== null) judgeReturned(context, value)
}

export const visitArrowBody = <N extends AstNode>(context: Context<N>, node: N) => {
  const body = context.engine.field(node, 'body')

  if (body === null || is(context, body, 'Block') || context.engine.field(node, 'type') === null) return


  judgeReturned(context, body)
}

export const visitCall = <N extends AstNode>(context: Context<N>, node: N) => {
  for (const argument of context.engine.items(node, 'arguments')) {
    reportCalls(context, argument, context.engine.contextualTypeOf(argument), (type) => `passing it where \`${type}\` is expected`)
  }
}
