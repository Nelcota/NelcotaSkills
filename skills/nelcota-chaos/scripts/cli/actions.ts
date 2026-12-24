// What a scenario does to the loaded page before the measurement: mutate the DOM, open every popup, or
// double-click the configured buttons while the guard counts the writes they send.

import { FIXES } from '../probe/cause.ts'
import type { RawGroup } from '../probe/types.ts'
import { pointOf, sleep, type Point } from './page.ts'
import type { Plan } from './plan.ts'
import { isRecord } from '../kit/result.ts'
import { findJumps } from './jumps.ts'
import type { Scenario } from './scenarios.ts'
import type { Session } from './session.ts'

// reopen: a popup that was cut, opened again for the screenshot so the cut shows.
export type Prepared = { skipped: string | null; extra: RawGroup[]; reopen: number | null }

const OPEN_WAIT = 250
const CLOSE_WAIT = 120
// Two clicks this far apart are a double click; the stubbed write answers after 300ms, so both land while pending.
const DOUBLE_CLICK_GAP = 60
const WRITES_WAIT = 1200

const done = (skipped: string | null = null, extra: RawGroup[] = [], reopen: number | null = null): Prepared => ({ skipped, extra, reopen })

const call = (session: Session, method: string, ...args: unknown[]) => session.page.evaluate(`globalThis.__chaos.${method}(${args.map((arg) => JSON.stringify(arg)).join(', ')})`)

const isPoint = (value: unknown): value is Point => isRecord(value) && typeof value['x'] === 'number' && typeof value['y'] === 'number'

const mutate = async (session: Session, plan: Plan, name: string) => {
  const changed = await call(session, 'mutate', name, { seed: plan.seed, ignore: plan.ignore })

  return done(typeof changed === 'number' && changed > 0 ? null : 'nothing on the page to change')
}

const openAt = async (session: Session, index: number) => {
  const point = await call(session, 'openTrigger', index)

  if (!isPoint(point)) return null


  await session.page.click(point)
  await sleep(OPEN_WAIT)

  return point
}

// Opens, checks and closes one popup. Returns how many findings it gave, or null when the trigger navigated away:
// a link, not a popup, and the audit stops there rather than measure another page.
const tryPopup = async (session: Session, index: number, url: string) => {
  const point = await openAt(session, index)

  if (point === null) return 0

  if ((await session.page.url()) !== url) return null


  const found = await call(session, 'checkPopup', index)

  await session.page.press('Escape')
  await sleep(CLOSE_WAIT)

  if ((await call(session, 'isTriggerOpen', index)) === true) await session.page.click(point)


  return typeof found === 'number' ? found : 0
}

export const reopenPopup = async (session: Session, index: number) => {
  await openAt(session, index)
}

export const restorePage = async (session: Session, plan: Plan, url: string) => {
  await session.page.navigate(url)

  for (const step of plan.steps) await session.page.act(step)

  if (plan.steps.length > 0) await session.page.idle()

  await session.ensureProbe()
}

const onPopupNavigation = async (session: Session, plan: Plan, url: string, state: { index: number; checked: number; reopen: number | null }) => {
  await restorePage(session, plan, url)

  if (state.reopen !== null) {
    await call(session, 'triggers', plan.overlays, plan.ignore)

    for (let prev = 0; prev < state.index; prev += 1) await tryPopup(session, prev, url)
  }

  return state.checked === 0 ? done('trigger navigated to another page') : done(null, [], state.reopen)
}

const openPopups = async (session: Session, plan: Plan) => {
  const count = await call(session, 'triggers', plan.overlays, plan.ignore)
  const url = await session.page.url()

  if (typeof count !== 'number' || count === 0) return done('no menu, popover or disclosure to open')


  let reopen: number | null = null
  let checked = 0

  for (let index = 0; index < count; index += 1) {
    const found = await tryPopup(session, index, url)

    if (found === null) return onPopupNavigation(session, plan, url, { index, checked, reopen })

    checked += 1

    if (found > 0) reopen ??= index
  }

  return done(null, [], reopen)
}

const lockScript = (selector: string) => `(() => {
  const el = document.querySelector(${JSON.stringify(selector)})
  return el !== null && (el.matches(':disabled') || el.getAttribute('aria-disabled') === 'true' || el.getAttribute('aria-busy') === 'true')
})()`

const doubleSubmit = (selector: string, writes: number, isLocked: boolean): RawGroup => ({
  key: `no-submit-lock|${selector}`,
  kinds: ['double-submit'],
  sev: 'major',
  n: 1,
  els: [selector],
  cause: { kind: 'no-submit-lock', el: selector, sig: selector, prop: 'disabled', is: `${String(writes)} writes to one endpoint from one double click${isLocked ? '' : ', never disabled'}`, fix: FIXES['no-submit-lock'] },
  metric: writes,
})

const clickTwice = async (session: Session, selector: string) => {
  const point = await pointOf(session.page.evaluate, selector)

  if (point === null) return { matched: false, group: null }


  const started = Date.now()

  await session.page.click(point, 1)

  const isLocked = (await session.page.evaluate(lockScript(selector))) === true

  await sleep(DOUBLE_CLICK_GAP)
  await session.page.click(point, 2)
  await sleep(WRITES_WAIT)

  // The same write twice is the double submit; a beacon or heartbeat sent beside it goes to another endpoint.
  const writes = session.network.repeatedWritesSince(started)

  return { matched: true, group: writes >= 2 ? doubleSubmit(selector, writes, isLocked) : null }
}

const doubleClicks = async (session: Session, plan: Plan, url: string) => {
  if (plan.allowWrites) return done('needs the write guard: run without --allow-writes')

  if (plan.clicks.length === 0) return done('no "clicks" selectors in the config')


  const extra: RawGroup[] = []
  let matched = 0

  for (const selector of plan.clicks) {
    if (matched > 0) await restorePage(session, plan, url)

    const clicked = await clickTwice(session, selector)

    if (clicked.matched) matched += 1

    if (clicked.group !== null) extra.push(clicked.group)
  }

  return matched === 0 ? done('none of the "clicks" selectors matched on this page') : done(null, extra)
}

export const prepare = async (session: Session, plan: Plan, scenario: Scenario, url: string): Promise<Prepared> => {
  if (scenario.mutate !== null) return mutate(session, plan, scenario.mutate)

  if (scenario.action === 'overlays') return openPopups(session, plan)

  if (scenario.action === 'double-click') return doubleClicks(session, plan, url)

  if (scenario.action === 'jumps') return plan.allowWrites ? done('needs the write guard: run without --allow-writes') : done(null, await findJumps(session, plan, () => restorePage(session, plan, url)))


  return done()
}
