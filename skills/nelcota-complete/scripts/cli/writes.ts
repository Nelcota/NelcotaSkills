// What changes the data: delete one row, and act on two ticked ones.

import type { Plan } from './args.ts'
import type { Shown, Tab } from './tab.ts'
import { BOX, countMiss, missingFrom, quoted, reloadMiss, saidAfter, tickedIn, type Verdict } from './verdict.ts'

const PAIR = 2
const SHOWN = 3

const answer = async (tab: Tab, selector: string | null) => {
  if (selector !== null && (await tab.isOnScreen(selector))) await tab.click(selector)
}

// The first press is inside the row; the others, when the button lives in the item's own panel, anywhere on the page.
const pressRemove = async (tab: Tab, plan: Plan, says: boolean) => {
  tab.heard.says = says
  await tab.pressIn(plan.rows ?? '', 0, plan.remove[0] ?? '')
  await tab.read()

  for (const selector of plan.remove.slice(1)) {
    await tab.click(selector)
    await tab.read()
  }
}

const asks = async (tab: Tab, plan: Plan) => tab.heard.asked.length > 0 || (plan.confirm !== null && (await tab.isOnScreen(plan.confirm)))

// Gone without a question: only an undo makes that right.
const undoMiss = async (tab: Tab, plan: Plan, before: Shown): Promise<Verdict> => {
  if (plan.undo === null || !(await tab.isOnScreen(plan.undo))) return 'one click deletes for good: the page does not ask, and no undo is on the screen (if there is one, pass it with --undo)'

  await tab.click(plan.undo)

  const back = missingFrom(before.rows, (await tab.read()).rows)

  return back.length === 0 ? null : `undo does not bring back ${quoted(back[0]?.text ?? '')}`
}

const goneMiss = (before: Shown, after: Shown): Verdict => {
  const target = before.rows[0]?.text ?? ''
  const gone = missingFrom(before.rows, after.rows)

  if (gone.length === 0) return `${quoted(target)} is still in the list; ${saidAfter(before, after)}`

  if (gone.some((row) => row.text !== target)) return `${String(gone.length)} rows left the list instead of one`


  return null
}

// Said no: everything has to be there still. Then the same again, up to the question.
const refuseMiss = async (tab: Tab, plan: Plan, { before, open }: { before: Shown; open: () => Promise<Shown> }): Promise<Verdict> => {
  if (tab.heard.asked.length === 0 && plan.refuse === null) return null

  await answer(tab, plan.refuse)

  const [lost] = missingFrom(before.rows, (await tab.read()).rows)

  if (lost !== undefined) return `answering no still deletes ${quoted(lost.text)}`

  const unloaded = reloadMiss(await open())

  if (unloaded !== null) return unloaded

  await pressRemove(tab, plan, true)

  return null
}

export const tryRemove = async (tab: Tab, plan: Plan, open: () => Promise<Shown>): Promise<Verdict> => {
  const before = await tab.read()

  if (before.rows.length === 0) return 'the list has no rows to delete'

  await pressRemove(tab, plan, false)

  const asked = await asks(tab, plan)
  const pressed = await tab.read()

  if (!asked) return goneMiss(before, pressed) ?? undoMiss(tab, plan, before)


  const refused = await refuseMiss(tab, plan, { before, open })

  if (refused !== null) return refused

  await answer(tab, plan.confirm)

  const miss = goneMiss(before, await tab.read())

  if (miss !== null) return miss


  return missingFrom(before.rows, (await open()).rows).length === 0 ? 'the deleted row is back after a reload' : null
}

const pairMiss = (before: Shown, after: Shown): Verdict => {
  const changed = missingFrom(before.rows, after.rows)
  const wanted = before.rows.slice(0, PAIR).map((row) => row.text)

  if (changed.length === 0) return `nothing changed in the two ticked rows; ${saidAfter(before, after)}`

  if (changed.length !== PAIR || changed.some((row) => !wanted.includes(row.text))) return `two rows were ticked and ${String(changed.length)} changed: ${changed.slice(0, SHOWN).map((row) => quoted(row.text)).join(', ')}; ${saidAfter(before, after)}`


  return null
}

export const tryBulk = async (tab: Tab, plan: Plan): Promise<Verdict> => {
  const before = await tab.read()

  if (before.rows.length < PAIR) return 'the list has fewer than two rows'

  // The first tick may bring up a bar that pushes the rows down: a person looks again before the second.
  for (let index = 0; index < PAIR; index += 1) {
    await tab.pressIn(plan.rows ?? '', index, BOX)
    await tab.read()
  }

  const picked = await tab.read()

  if (tickedIn(picked.rows) !== PAIR) return `two rows were ticked and ${String(tickedIn(picked.rows))} stayed ticked`

  tab.heard.says = true

  for (const step of plan.pick) await tab.act(step)

  await tab.click(plan.bulk ?? '')
  await tab.read()
  await answer(tab, plan.confirm)

  const after = await tab.read()

  return pairMiss(before, after) ?? countMiss(after)
}
