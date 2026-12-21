// What a rule gets while the file is walked, and the helpers every rule uses to read and quote code.

import type { AstNode, Engine, KindName, SourceUnit, TypeInfo } from '../engine/engine.types.ts'
import type { RuleName } from './catalog.ts'

export type Draft = {
  rule: RuleName
  // Offset in the file where the finding points.
  at: number
  cause: string
  // What several findings share, when fixing it once fixes them all: `res.json()`, `fetchJson`.
  root: string | null
  // Other places the finding covers, as file:line.
  sites: string[]
}

export type Context<N extends AstNode> = {
  engine: Engine<N>
  source: SourceUnit<N>
  report: (draft: Draft) => void
}

const MAX_QUOTE = 60

export const is = <N extends AstNode>(context: Context<N>, node: N | null, ...names: KindName[]): node is N =>
  node !== null && names.some((name) => context.engine.kinds[name] === node.kind)

export const textOf = <N extends AstNode>(context: Context<N>, node: N) => context.source.text.slice(context.engine.start(node), context.engine.end(node))

// Code quoted in a cause: one line, short.
export const quote = <N extends AstNode>(context: Context<N>, node: N) => {
  const flat = textOf(context, node).replace(/\s+/g, ' ').trim()

  return flat.length > MAX_QUOTE ? `${flat.slice(0, MAX_QUOTE - 1)}…` : flat
}

// The expression without the parentheses and awaits around it.
export const unwrap = <N extends AstNode>(context: Context<N>, node: N): N => {
  if (!is(context, node, 'ParenthesizedExpression', 'AwaitExpression')) return node


  const inner = context.engine.field(node, 'expression')

  return inner === null ? node : unwrap(context, inner)
}

export const isCast = <N extends AstNode>(context: Context<N>, node: N | null): node is N => is(context, node, 'AsExpression', 'TypeAssertionExpression')

// Where an unchecked value comes from, as the fix will name it: the call that made it (`res.json()`), or the expression.
export const originOf = <N extends AstNode>(context: Context<N>, node: N) => {
  const inner = unwrap(context, node)
  const callee = is(context, inner, 'CallExpression') ? context.engine.field(inner, 'expression') : null

  return callee === null ? quote(context, inner) : `${quote(context, callee)}()`
}

// A type the code states on purpose: not any, unknown (or Promise<unknown>), an error or a type parameter the caller picks.
export const isConcrete = (type: TypeInfo | null): type is TypeInfo =>
  type !== null && !type.isAny && !type.carriesUnknown && !type.isError && !type.hasTypeParameter

export const draft = (rule: RuleName, at: number, cause: string, root: string | null = null): Draft => ({ rule, at, cause, root, sites: [] })
