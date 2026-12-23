import type { Hunk } from './repository.ts'
import { type Group, type Line, placeAt } from './search.ts'
import { insideOf, isCode, type Token, tokensOf } from './text.ts'

const COMPARISON = /^(?:<|>|<=|>=)$/
const ENOUGH = 0.45
const COMMON = 0.02

// A line as its operations: names of variables do not count, methods, called functions and literals do.
const shapeOf = (tokens: Token[]) =>
  tokens.map((token, index) => {
    if (token.kind === 'mark') return COMPARISON.test(token.text) ? '<>' : token.text

    if (token.kind !== 'word') return `'${insideOf(token)}'`

    const isNamed = tokens[index - 1]?.text === '.' || tokens[index + 1]?.text === '('

    return isNamed ? token.text : '_'
  })

const triplesOf = (shape: string[]) => shape.slice(0, -2).map((_, index) => shape.slice(index, index + 3).join(' '))

const MEANINGFUL = /[\p{L}\p{N}"%]|<>/u

// The part of the old line that the fix changed, with its neighbours.
const changedTriples = (hunk: Hunk) => {
  const kept = new Set(hunk.added.flatMap((line) => tokensOf(line).map((token) => token.text)))

  return hunk.removed.filter(isCode).flatMap((line) => {
    const tokens = tokensOf(line)
    const changed = tokens.map((token) => !kept.has(token.text))

    return triplesOf(shapeOf(tokens)).filter((triple, index) => changed.slice(index, index + 3).some(Boolean) && MEANINGFUL.test(triple.replaceAll('_', '')))
  })
}

type Shapes = { linesWith: Map<string, Line[]>; count: number }

const shapesOf = (lines: Line[]): Shapes => {
  const code = lines.filter((line) => isCode(line.text))
  const linesWith = new Map<string, Line[]>()

  for (const line of code) {
    for (const triple of new Set(triplesOf(shapeOf(tokensOf(line.text))))) {
      const known = linesWith.get(triple)

      if (known !== undefined) known.push(line)

      if (known === undefined) linesWith.set(triple, [line])
    }
  }

  return { linesWith, count: code.length }
}

// A rare operation says more than a common one, and one that is everywhere says nothing.
const weightIn = ({ linesWith, count }: Shapes, triple: string) => {
  const found = linesWith.get(triple)?.length ?? 0

  return found > Math.max(12, count * COMMON) ? 0 : 1 / Math.sqrt(found + 1)
}

const hasLiteral = (triple: string) => /(?:^| )'/.test(triple)

const similarTo = (wanted: string[], shapes: Shapes) => {
  const total = wanted.reduce((sum, triple) => sum + weightIn(shapes, triple), 0)
  const shared = new Map<Line, number>()
  const literals = wanted.filter(hasLiteral)
  const sharesLiteral = new Set(literals.flatMap((triple) => shapes.linesWith.get(triple) ?? []))

  for (const triple of wanted) {
    const weight = weightIn(shapes, triple)

    if (weight === 0) continue

    for (const line of shapes.linesWith.get(triple) ?? []) shared.set(line, (shared.get(line) ?? 0) + weight / total)
  }

  return [...shared]
    .filter(([line, share]) => share >= ENOUGH && (literals.length === 0 || sharesLiteral.has(line)))
    .map(([line, share]) => placeAt(line, { why: 'does the same operation', score: share * 6 }))
}

const skeletonOf = (lines: string[]) =>
  lines.flatMap((line) => tokensOf(line).map((token) => (token.kind === 'string' || token.kind === 'number' ? token.kind : token.text))).join(' ')

// Another number or another text in the same line is a new value, not a corrected operation.
const isCorrection = (hunk: Hunk) => hunk.added.length > 0 && hunk.removed.length > 0 && skeletonOf(hunk.added) !== skeletonOf(hunk.removed)

// The same mistake, written by someone else under another name.
export const shapeGroups = (hunks: Hunk[], lines: Line[]): Group[] => {
  const corrected = hunks.filter(isCorrection)

  if (corrected.length === 0) return []

  const shapes = shapesOf(lines)

  return corrected.map((hunk) => ({
    title: `${hunk.file}:${hunk.line} was corrected. Lines that do the same thing`,
    places: similarTo([...new Set(changedTriples(hunk))], shapes),
  }))
}
