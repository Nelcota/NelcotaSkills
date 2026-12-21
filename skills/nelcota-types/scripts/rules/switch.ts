// A switch over a union of literals that leaves members out: they fall through, or into a default that hides them.

import type { AstNode, LiteralKey } from '../engine/engine.types.ts'
import { draft, is, quote, type Context } from './context.ts'

const MIN_MEMBERS = 2

export const literalLabel = (key: LiteralKey) => {
  if (key.startsWith('s:')) return JSON.stringify(key.slice(2))

  if (key.startsWith('n:') || key.startsWith('b:')) return key.slice(2)


  return key
}

const singleLiteralOf = <N extends AstNode>(context: Context<N>, clause: N): LiteralKey | null => {
  if (!is(context, clause, 'CaseClause')) return null


  const test = context.engine.field(clause, 'expression')
  const literals = test === null ? null : (context.engine.typeOf(test)?.literals ?? null)

  return literals?.length === 1 ? (literals[0] ?? null) : null
}

// Every single literal the cases statically match. Non-literal or union-typed cases cannot guarantee coverage.
const coveredBy = <N extends AstNode>(context: Context<N>, clauses: N[]) => {
  const covered = new Set<LiteralKey>()
  let dynamic = false

  for (const clause of clauses) {
    const literal = singleLiteralOf(context, clause)

    if (literal !== null) covered.add(literal)

    if (literal === null && is(context, clause, 'CaseClause')) dynamic = true
  }

  return { covered, dynamic }
}

// What the switch is over, when it is a union of literals: the subject, every member and the clauses.
const shapeOf = <N extends AstNode>(context: Context<N>, node: N) => {
  const subject = context.engine.field(node, 'expression')
  const block = context.engine.field(node, 'caseBlock')
  const members = subject === null ? null : (context.engine.typeOf(subject)?.literals ?? null)

  if (subject === null || block === null || members === null || members.length < MIN_MEMBERS) return null


  return { subject, members, clauses: context.engine.items(block, 'clauses') }
}

export const visitSwitch = <N extends AstNode>(context: Context<N>, node: N) => {
  const shape = shapeOf(context, node)

  if (shape === null) return


  const { subject, members, clauses } = shape
  const { covered, dynamic } = coveredBy(context, clauses)
  const missing = members.filter((member) => !covered.has(member))

  if (missing.length === 0) return


  const list = missing.map(literalLabel).join(', ')
  const hasDefault = clauses.some((clause) => is(context, clause, 'DefaultClause'))
  const at = context.engine.start(node)

  if (dynamic) {
    context.report(draft(hasDefault ? 'default-swallows' : 'non-exhaustive', at, `${list} have no guaranteed case: a broad case expression may match only at runtime`))

    return
  }

  if (hasDefault) {
    context.report(draft('default-swallows', at, `${list} fall into \`default\` unnamed; a member added to the type later will too, with no error`))

    return
  }

  context.report(draft('non-exhaustive', at, `${quote(context, subject)} can also be ${list}: no case handles it, and nothing says so`))
}
