// What a person does on a list without changing the data: tick everything, and search for what is not there.

import type { Shown, Tab } from './tab.ts'
import { BOX, countMiss, missingFrom, newLines, tickedIn, type Verdict } from './verdict.ts'

const NOBODY = 'zqxjkvw'

export const allMiss = (shown: Shown): Verdict => {
  const boxes = shown.rows.filter((row) => row.ticked !== null)
  const ticked = tickedIn(shown.rows)

  if (boxes.length === 0) return 'no row has a checkbox'

  if (ticked < boxes.length) return `one press ticks ${String(ticked)} of ${String(boxes.length)} rows`


  return countMiss(shown)
}

const noneMiss = (shown: Shown): Verdict => {
  const left = tickedIn(shown.rows)

  return left === 0 ? null : `a second press leaves ${String(left)} ticked`
}

const partMiss = (shown: Shown): Verdict => {
  if (shown.all === true) return 'one row is unticked and "select all" still looks ticked'


  return countMiss(shown)
}

export const tryAll = async (tab: Tab, { rows, all }: { rows: string; all: string }): Promise<Verdict> => {
  await tab.click(all)

  const first = await tab.read()
  const miss = allMiss(first)

  if (miss !== null) return miss

  // A button that only ticks has no second press to undo it.
  if (first.all === null) return null

  await tab.click(all)

  const none = noneMiss(await tab.read())

  if (none !== null) return none

  await tab.click(all)
  await tab.read()
  await tab.pressIn(rows, 0, BOX)

  return partMiss(await tab.read())
}

const emptyMiss = (before: Shown, after: Shown): Verdict => {
  const known = new Set(before.rows.map((row) => row.text))
  const found = after.rows.filter((row) => known.has(row.text))

  if (found.length > 0) return `a word nobody has still shows ${String(found.length)} rows`

  // The message is often a row of the table itself.
  if (after.rows.some((row) => row.text !== '')) return null

  // The same line with other numbers ("0 orders, page 1 of 1") tells nobody that the search found nothing.
  const shape = (line: string) => line.replaceAll(/\d+/g, '#')

  const shapes = new Set(before.lines.map(shape))

  return newLines(before, after).some((line) => !shapes.has(shape(line))) ? null : 'the list goes empty and nothing says that the search found nothing'
}

export const trySearch = async (tab: Tab, search: string): Promise<Verdict> => {
  const before = await tab.read()

  await tab.type(search, NOBODY)

  const miss = emptyMiss(before, await tab.read())

  if (miss !== null) return miss

  await tab.type(search, '')

  const back = missingFrom(before.rows, (await tab.read()).rows)

  return back.length === 0 ? null : `with the search cleared, ${String(back.length)} of ${String(before.rows.length)} rows do not come back`
}
