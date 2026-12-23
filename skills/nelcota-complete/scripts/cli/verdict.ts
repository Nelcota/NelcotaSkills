// How a use ends, and the comparisons every use makes between two reads of the list.

import type { Row, Shown } from './tab.ts'

export type Use = { name: string; state: 'pass' | 'fail' | 'skipped'; detail: string }

// null: it worked. A string says what a person would see go wrong.
export type Verdict = string | null

export const BOX = 'input[type="checkbox"], [role="checkbox"]'

const QUOTE_LIMIT = 50

export const quoted = (text: string) => `"${text.length > QUOTE_LIMIT ? `${text.slice(0, QUOTE_LIMIT)}…` : text}"`

export const tickedIn = (rows: Row[]) => rows.filter((row) => row.ticked === true).length

// The number the page shows has to be the number of ticks, or more when it counts other pages too.
export const countMiss = ({ count, rows }: Shown): Verdict => {
  if (count === null) return null


  const ticked = tickedIn(rows)

  // With nothing ticked, the bar that has the number is usually gone.
  if (ticked === 0) return null

  const numbers = (count.match(/\d+/g) ?? []).map(Number)

  return numbers.some((number) => number >= ticked) ? null : `${String(ticked)} are ticked and the page says ${quoted(count)}`
}

// The rows of the first read that the second no longer has, one by one: two equal rows are two.
export const missingFrom = (before: Row[], after: Row[]) => {
  const left = after.map((row) => row.text)

  return before.filter((row) => {
    const at = left.indexOf(row.text)

    if (at !== -1) left.splice(at, 1)


    return at === -1
  })
}

// A reload that brings no rows back: the data was not saved, or the list is behind a tab again.
export const reloadMiss = (after: Shown): Verdict =>
  after.rows.length > 0 ? null : 'after a reload no row is on the screen: the page did not save them, or it opens somewhere else and needs --do to come back to the list'

// Lines that were not on the page before: what it says about what just happened.
export const newLines = (before: Shown, after: Shown) => {
  const known = new Set(before.lines)
  const rows = new Set(after.rows.map((row) => row.text))

  return after.lines.filter((line) => !known.has(line) && ![...rows].some((row) => row.includes(line)))
}

// What the page answered, for a report: a refusal that explains itself is not a bug.
export const saidAfter = (before: Shown, after: Shown) => (newLines(before, after).length === 0 ? 'the page says nothing' : `the page says: ${newLines(before, after).slice(0, 2).join(' / ')}`)
