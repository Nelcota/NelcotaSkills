// Removes items from the keyboard and checks where focus goes: the pressed button leaves the page with its item.
// Runs only when asked with --remove, since it deletes whatever the page deletes.

import { isRecord } from '../kit/result.ts'
import type { Place, Removers } from '../probe/types.ts'
import type { Observation } from './findings.ts'
import type { Page } from './page.ts'
import type { Plan } from './plan.ts'

// Time for a control to show up, or for an item to leave when a request comes first.
const PATIENCE = 3000
// Time for the page to act on a setup key, and to move focus after an item left.
const SETTLE = 300
const FOCUS_PATIENCE = 1200
const POLL = 50
// The last item first, then up to this many from the top of the list, which empties a short one.
const MAX_FROM_TOP = 3

export type Removal = { observations: Observation[]; unproven: string[] }

type Step = { observations: Observation[]; left: number; unproven: string | null }

const call = (page: Page, name: string, ...args: unknown[]) => page.evaluate(`globalThis.__focus.${name}(${args.map((arg) => JSON.stringify(arg)).join(', ')})`)

const numberOf = (value: unknown) => (typeof value === 'number' ? value : 0)

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

const until = async (check: () => Promise<boolean>, patience: number) => {
  const deadline = Date.now() + patience

  while (Date.now() < deadline) {
    if (await check()) return true

    await wait(POLL)
  }

  return check()
}

const countOf = async (page: Page, selector: string) => numberOf(await call(page, 'matchCount', selector))

const pressKey = async (page: Page, key: number) => {
  await call(page, 'focusKey', key)
  await page.press('Enter')
}

// Presses Enter on the first match, once it is on screen.
const pressFirst = async (page: Page, selector: string) => {
  if (!(await until(async () => (await countOf(page, selector)) > 0, PATIENCE))) return false


  await pressKey(page, numberOf(await call(page, 'matchKey', selector, 'first')))

  return true
}

const isPlace = (value: unknown): value is Place => isRecord(value) && typeof value['index'] === 'number' && typeof value['count'] === 'number'

const placeOf = async (page: Page): Promise<Place> => {
  const place = await call(page, 'placeOfFocus')

  return isPlace(place) ? place : { index: -1, count: 0 }
}

// The stops that left with the item stood right before or after it, so going on from its place lands no earlier than this.
export const isSentBack = (before: Place, after: Place, landed: Place) => {
  if (before.index === -1 || landed.index === -1) return false


  return landed.index < before.index - Math.max(1, before.count - after.count)
}

// Focus fell to the page. Chromium remembers the spot, so the next Tab says how much was lost: the ring, or the place too.
const lostObservation = async (page: Page, sel: string, before: Place): Promise<Observation> => {
  const after = await placeOf(page)

  await page.press('Tab')
  await page.frame()

  const landed = await placeOf(page)
  const key = numberOf(await call(page, 'activeKey'))
  const next = key === 0 ? 'the browser' : String(await call(page, 'selectorOfKey', key))

  if (isSentBack(before, after, landed)) return { rule: 'removal-lost', sel, cause: `removing the item leaves focus on the page, and the next Tab goes back to ${next}` }


  return { rule: 'removal-lost', sel, sev: 'warn', cause: 'removing the item leaves focus on the page: no ring, and nothing is read until the next Tab' }
}

const removeOne = async (page: Page, plan: Plan, selector: string, which: 'first' | 'last'): Promise<Step> => {
  const count = await countOf(page, selector)
  const key = numberOf(await call(page, 'matchKey', selector, which))
  const sel = String(await call(page, 'selectorOfKey', key))

  await call(page, 'focusKey', key)

  const before = await placeOf(page)

  await page.press('Enter')

  for (const confirm of plan.confirm) {
    if (!(await pressFirst(page, confirm))) return { observations: [], left: count, unproven: `--confirm ${confirm} did not show up after Enter on ${sel}` }
  }

  if (!(await until(async () => (await countOf(page, selector)) < count, PATIENCE))) {
    return { observations: [], left: count, unproven: `Enter on ${sel} removed nothing: if it asks first, pass the button that confirms with --confirm` }
  }

  await wait(SETTLE)

  const left = await countOf(page, selector)
  const isKept = await until(async () => numberOf(await call(page, 'activeKey')) !== 0, FOCUS_PATIENCE)

  return { observations: isKept ? [] : [await lostObservation(page, sel, before)], left, unproven: null }
}

// A fresh page with the setup pressed, and the control on screen. Null when it is there, else what is missing.
const prepare = async (page: Page, reload: () => Promise<void>, plan: Plan, selector: string): Promise<string | null> => {
  await reload()

  for (const setup of plan.setup) {
    if (!(await pressFirst(page, setup))) return `--setup ${setup} matches nothing on screen`

    await wait(SETTLE)
  }

  const isThere = await until(async () => (await countOf(page, selector)) > 0, PATIENCE)

  return isThere ? null : `--remove ${selector} matches nothing on screen: bring an item there with --setup, or seed the page`
}

const failed = (reason: string): Removal => ({ observations: [], unproven: [reason] })

const removeFromTop = async (page: Page, plan: Plan, selector: string): Promise<Removal> => {
  const observations: Observation[] = []

  for (let round = 0; round < MAX_FROM_TOP; round += 1) {
    const step = await removeOne(page, plan, selector, 'first')

    observations.push(...step.observations)

    if (step.unproven !== null) return { observations, unproven: [step.unproven] }

    if (step.left === 0) break
  }

  return { observations, unproven: [] }
}

const testSelector = async (page: Page, reload: () => Promise<void>, plan: Plan, selector: string): Promise<Removal> => {
  const missing = await prepare(page, reload, plan, selector)

  if (missing !== null) return failed(missing)


  const last = await removeOne(page, plan, selector, 'last')

  if (last.unproven !== null) return failed(last.unproven)

  // It was the only item: there is no other place in the list to try.
  if (last.left === 0) return { observations: last.observations, unproven: [] }


  const again = await prepare(page, reload, plan, selector)

  if (again !== null) return { observations: last.observations, unproven: [again] }


  const top = await removeFromTop(page, plan, selector)

  return { observations: [...last.observations, ...top.observations], unproven: top.unproven }
}

export const testRemovals = async (page: Page, reload: () => Promise<void>, plan: Plan): Promise<Removal> => {
  const results: Removal[] = []

  for (const selector of plan.remove) results.push(await testSelector(page, reload, plan, selector))

  return { observations: results.flatMap((result) => result.observations), unproven: results.flatMap((result) => result.unproven) }
}

const isRemovers = (value: unknown): value is Removers => isRecord(value) && typeof value['n'] === 'number' && Array.isArray(value['els']) && value['els'].every((el) => typeof el === 'string')

// What looks like it removes an item, for the report to name when nobody asked to press it.
export const listRemovers = async (page: Page, plan: Plan): Promise<Removers | null> => {
  if (plan.remove.length > 0) return null


  const found = await call(page, 'removers')

  return isRemovers(found) && found.n > 0 ? found : null
}
