// `any` from outside (a response, JSON.parse, a storage read) handed to code that states a real type.
// Reported where it enters: a declared variable, an assignment, an object/array literal, a return, an argument or `satisfies`.
// Casts are left to casts.ts.

import type { AstNode } from '../engine/engine.types.ts'
import { draft, is, isCast, isConcrete, originOf, quote, textOf, unwrap, type Context } from './context.ts'

const ASSET = /^['"`][^'"`]*\.(?:png|jpe?g|webp|avif|gif|svg|bmp|ico|mp3|mp4|webm|wav|ttf|otf|woff2?|lottie)['"`]$/i
const ASSIGN_OPERATORS = new Set(['=', '??=', '||=', '&&='])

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

export const visitVariable = <N extends AstNode>(context: Context<N>, node: N) => {
  const initializer = context.engine.field(node, 'initializer')
  const name = context.engine.field(node, 'name')

  if (initializer === null || name === null || isCast(context, unwrap(context, initializer))) return

  if (!isAnyFromCall(context, initializer)) return


  const annotation = context.engine.field(node, 'type')

  if (annotation === null) {
    reportInferred(context, name, initializer)

    return
  }

  if (!isConcrete(context.engine.typeOf(annotation))) return


  reportPromise(context, initializer, `\`${quote(context, name)}: ${quote(context, annotation)}\``)
}

export const visitAssignment = <N extends AstNode>(context: Context<N>, node: N) => {
  const operator = context.engine.field(node, 'operatorToken')
  const left = context.engine.field(node, 'left')
  const right = context.engine.field(node, 'right')

  if (operator === null || left === null || right === null || !ASSIGN_OPERATORS.has(textOf(context, operator))) return

  if (isCast(context, unwrap(context, right)) || !isAnyFromCall(context, right)) return


  const expected = context.engine.typeOf(left)

  if (!isConcrete(expected)) return


  reportPromise(context, right, `assigning it to \`${quote(context, left)}: ${expected.text}\``)
}

export const visitPropertyAssignment = <N extends AstNode>(context: Context<N>, node: N) => {
  const initializer = context.engine.field(node, 'initializer')
  const name = context.engine.field(node, 'name')

  if (initializer === null || name === null || isCast(context, unwrap(context, initializer)) || !isAnyFromCall(context, initializer)) return


  const expected = context.engine.contextualTypeOf(initializer)

  if (expected === null) {
    reportInferred(context, name, initializer)

    return
  }

  if (!isConcrete(expected)) return


  reportPromise(context, initializer, `putting it in \`${quote(context, name)}: ${expected.text}\``)
}

export const visitArray = <N extends AstNode>(context: Context<N>, node: N) => {
  for (const element of context.engine.items(node, 'elements')) {
    if (isCast(context, unwrap(context, element)) || !isAnyFromCall(context, element)) continue

    const expected = context.engine.contextualTypeOf(element)

    if (isConcrete(expected)) reportPromise(context, element, `putting it in an element typed \`${expected.text}\``)
  }
}

export const visitSatisfies = <N extends AstNode>(context: Context<N>, node: N) => {
  const value = context.engine.field(node, 'expression')
  const target = context.engine.field(node, 'type')

  if (value === null || target === null || isCast(context, unwrap(context, value)) || !isAnyFromCall(context, value)) return


  const expected = context.engine.typeOf(target)

  if (isConcrete(expected)) reportPromise(context, value, `checking it with \`satisfies ${quote(context, target)}\``)
}

// A returned value, or an arrow function's expression body, checked against the return type the function declares.
const judgeReturned = <N extends AstNode>(context: Context<N>, value: N) => {
  if (isCast(context, unwrap(context, value)) || !isAnyFromCall(context, value)) return


  const expected = context.engine.contextualTypeOf(value)

  if (!isConcrete(expected)) return


  reportPromise(context, value, `returning it as \`${expected.text}\``)
}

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
    if (isCast(context, unwrap(context, argument)) || !isAnyFromCall(context, argument)) continue

    const expected = context.engine.contextualTypeOf(argument)

    if (isConcrete(expected)) reportPromise(context, argument, `passing it where \`${expected.text}\` is expected`)
  }
}
