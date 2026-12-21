// One walk over each file, handing every node to the rules that look at its kind.

import type { AstNode, Engine, KindName, SourceUnit } from '../engine/engine.types.ts'
import { visitArray, visitArrowBody, visitAssignment, visitCall, visitPropertyAssignment, visitReturn, visitSatisfies, visitVariable } from './any.ts'
import { visitAnyKeyword, visitCast, visitNonNull } from './casts.ts'
import { scanComments } from './comments.ts'
import type { Context, Draft } from './context.ts'
import { visitGeneric, visitTypedCall, type GenericState } from './generic.ts'
import { visitSwitch } from './switch.ts'

type Visitor = <N extends AstNode>(context: Context<N>, state: GenericState, node: N) => void

const VISITORS: [kind: KindName, visit: Visitor][] = [
  ['AsExpression', (context, _state, node) => visitCast(context, node)],
  ['TypeAssertionExpression', (context, _state, node) => visitCast(context, node)],
  ['NonNullExpression', (context, _state, node) => visitNonNull(context, node)],
  ['AnyKeyword', (context, _state, node) => visitAnyKeyword(context, node)],
  ['VariableDeclaration', (context, _state, node) => visitVariable(context, node)],
  ['PropertyDeclaration', (context, _state, node) => visitVariable(context, node)],
  ['Parameter', (context, _state, node) => visitVariable(context, node)],
  ['BinaryExpression', (context, _state, node) => visitAssignment(context, node)],
  ['PropertyAssignment', (context, _state, node) => visitPropertyAssignment(context, node)],
  ['ArrayLiteralExpression', (context, _state, node) => visitArray(context, node)],
  ['SatisfiesExpression', (context, _state, node) => visitSatisfies(context, node)],
  ['ReturnStatement', (context, _state, node) => visitReturn(context, node)],
  ['ArrowFunction', (context, _state, node) => visitArrowBody(context, node)],
  ['CallExpression', (context, _state, node) => visitCall(context, node)],
  ['CallExpression', (context, state, node) => visitTypedCall(context, state, node)],
  ['SwitchStatement', (context, _state, node) => visitSwitch(context, node)],
  ['FunctionDeclaration', (context, state, node) => visitGeneric(context, state, node)],
  ['FunctionExpression', (context, state, node) => visitGeneric(context, state, node)],
  ['ArrowFunction', (context, state, node) => visitGeneric(context, state, node)],
  ['MethodDeclaration', (context, state, node) => visitGeneric(context, state, node)],
]

const byKind = <N extends AstNode>(engine: Engine<N>) => {
  const table = new Map<number, Visitor[]>()

  for (const [name, visit] of VISITORS) {
    const kind = engine.kinds[name]

    table.set(kind, [...(table.get(kind) ?? []), visit])
  }

  return table
}

export const auditSource = <N extends AstNode>(engine: Engine<N>, source: SourceUnit<N>, state: GenericState): Draft[] => {
  const drafts: Draft[] = scanComments(source.text)
  const context: Context<N> = { engine, source, report: (found) => drafts.push(found) }
  const table = byKind(engine)
  const pending: N[] = [source.root]

  for (let node = pending.pop(); node !== undefined; node = pending.pop()) {
    for (const visit of table.get(node.kind) ?? []) visit(context, state, node)

    pending.push(...engine.children(node))
  }

  return drafts
}
