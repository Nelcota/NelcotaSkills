// The trips. Each one starts in a clean tab of a private context, so nothing is left over from the one before.

import { setTimeout as sleep } from 'node:timers/promises'

import { findBrowser, launchBrowser } from '../kit/browser.ts'
import { BLANK_HINT } from '../kit/blank.ts'
import { connectCdp, type Cdp } from '../kit/cdp.ts'
import { fail, firstLine, isRecord, ok, type Result } from '../kit/result.ts'
import { serveLocal } from '../kit/serve.ts'
import type { Overlay, Plan } from './args.ts'
import { missOf, unknownUrls } from './compare.ts'
import { DESKTOP, openTab, PHONE, shapeOf, type Shown, type Size, type Tab } from './tab.ts'

export type Trip = { name: string; state: 'pass' | 'fail' | 'skipped'; detail: string }

type World = { root: Cdp; plan: Plan; url: string; noise: ReadonlySet<string> }

const MAX_SCROLL_MISS = 150
const MORE_CLICKS = 2
const CLOCK_TICK = 1100

const idOf = (value: unknown, key: string) => {
  const id = isRecord(value) ? value[key] : undefined

  if (typeof id !== 'string') throw new Error(`the browser gave no ${key}`)


  return id
}

const inCleanTab = async <T>(world: World, size: Size, work: (tab: Tab) => Promise<T>): Promise<T> => {
  const context = idOf(await world.root.send('Target.createBrowserContext'), 'browserContextId')

  try {
    const targetId = idOf(await world.root.send('Target.createTarget', { url: 'about:blank', browserContextId: context }), 'targetId')
    const sessionId = idOf(await world.root.send('Target.attachToTarget', { targetId, flatten: true }), 'sessionId')

    return await work(await openTab(world.root.session(sessionId), size, world.noise))
  } finally {
    await world.root.send('Target.disposeBrowserContext', { browserContextId: context }).catch(() => undefined)
  }
}

// Lines in the same place that read the same but for a number or a code.
const drifted = (first: Shown, second: Shown) => {
  if (first.lines.length !== second.lines.length) return []


  return first.lines.filter((line, index) => line !== second.lines[index] && shapeOf(line) === shapeOf(second.lines[index] ?? '')).map(shapeOf)
}

// Two visits with nothing done in either, each read twice: what differs changes by itself, and says nothing about the
// state kept.
const noiseOf = async (world: World): Promise<ReadonlySet<string>> => {
  const visit = () =>
    inCleanTab(world, DESKTOP, async (tab) => {
      const first = await tab.go(world.url)

      await sleep(CLOCK_TICK)

      return { first, second: await tab.read() }
    })

  const [one, other] = await Promise.all([visit(), visit()])

  return new Set([...drifted(one.first, one.second), ...drifted(other.first, other.second), ...drifted(one.first, other.first)])
}

const judged = (name: string, miss: string | null, errors: string[]): Trip => {
  const problems = [...(miss === null ? [] : [miss]), ...errors.slice(0, 1).map((error) => `page error: ${error}`)]

  return { name, state: problems.length === 0 ? 'pass' : 'fail', detail: problems.join('; ') }
}

const skipped = (name: string, detail: string): Trip => ({ name, state: 'skipped', detail })

// A step that finds nothing is a wrong selector or a page that lost the control: either way the trip was not proven.
const attempt = async (name: string, work: () => Promise<Trip>): Promise<Trip> => work().catch((error: unknown) => ({ name, state: 'fail', detail: firstLine(error) }))

const change = async (tab: Tab, world: World) => {
  let shown = await tab.go(world.url)

  for (const step of world.plan.steps) shown = await tab.act(step)

  return shown
}

const typingTrip = (world: World) =>
  attempt('typing adds at most one history entry', () =>
    inCleanTab(world, DESKTOP, async (tab) => {
      const name = 'typing adds at most one history entry'
      const typed = world.plan.steps.filter((step) => step.kind === 'type')

      if (typed.length === 0) return skipped(name, 'no --do "type:…"')

      await tab.go(world.url)

      const before = await tab.entries()

      for (const step of typed) await tab.act(step)

      const added = (await tab.entries()) - before

      return judged(name, added > typed.length ? `${String(added)} entries added` : null, tab.errors)
    }),
  )

const reloadTrip = (world: World) =>
  attempt('reload keeps the state', () =>
    inCleanTab(world, DESKTOP, async (tab) => {
      const before = await change(tab, world)

      return judged('reload keeps the state', missOf(before, await tab.reload()), tab.errors)
    }),
  )

// Another person's browser: no storage, no history, only the link.
const linkTrips = async (world: World): Promise<Trip[]> => {
  const name = 'the link opens the same state in a clean tab'
  const before = await inCleanTab(world, DESKTOP, (tab) => change(tab, world)).catch((error: unknown) => firstLine(error))

  if (typeof before === 'string') return [{ name, state: 'fail', detail: before }]


  const read = (url: string) => inCleanTab(world, DESKTOP, async (tab) => ({ shown: await tab.go(url), errors: tab.errors }))

  const opened = await attempt(name, async () => {
    const after = await read(before.url)

    return judged(name, missOf(before, after.shown), after.errors)
  })
  const picked = world.plan.steps.flatMap((step) => (step.kind === 'select' ? [step.value] : []))
  const trips = [opened]

  for (const entry of unknownUrls(before.url, picked)) {
    const label = `an unknown "${entry.name}" in the link falls back to the default`

    trips.push(
      await attempt(label, async () => {
        const wrong = await read(entry.wrong)

        return judged(label, missOf((await read(entry.without)).shown, wrong.shown), wrong.errors)
      }),
    )
  }

  return trips
}

const scrollMiss = (before: Shown, after: Shown) => (Math.abs(before.scroll - after.scroll) <= MAX_SCROLL_MISS ? null : `scroll ${String(before.scroll)}px became ${String(after.scroll)}px`)

const loadMore = async (tab: Tab, more: string | null) => {
  if (more === null) return

  await tab.click(more)

  for (let count = 1; count < MORE_CLICKS && (await tab.isOnScreen(more)); count += 1) await tab.click(more)
}

const itemTrip = (world: World, open: string) => {
  const name = 'Back from an item keeps the state, the items and the place'

  return attempt(name, () =>
    inCleanTab(world, DESKTOP, async (tab) => {
      await tab.go(world.url)
      await loadMore(tab, world.plan.more)

      for (const step of world.plan.more === null ? world.plan.steps : []) await tab.act(step)

      const before = await tab.reveal(open)
      const item = await tab.click(open, 'last')

      if (item.url === before.url) return { name, state: 'fail', detail: `clicking ${open} did not change the address` }

      const after = await tab.back()
      const misses = [missOf(before, after), scrollMiss(before, after)].filter((miss) => miss !== null)

      return judged(name, misses.length === 0 ? null : misses.join('; '), tab.errors)
    }),
  )
}

const openOverlay = async (tab: Tab, overlay: Overlay) => {
  await tab.click(overlay.opener)

  if (!(await tab.isOnScreen(overlay.panel))) throw new Error(`${overlay.opener} did not show ${overlay.panel}`)
}

const hasLeft = (before: Shown, after: Shown) => after.url === 'about:blank' || new URL(after.url).pathname !== new URL(before.url).pathname

const closesTrip = (world: World, overlay: Overlay) => {
  const name = `phone: Back closes only ${overlay.panel}`

  return attempt(name, () =>
    inCleanTab(world, PHONE, async (tab) => {
      const before = await tab.go(world.url)

      await openOverlay(tab, overlay)

      if (hasLeft(before, await tab.back())) return judged(name, 'Back left the page', tab.errors)


      return judged(name, (await tab.isOnScreen(overlay.panel)) ? 'it is still open' : null, tab.errors)
    }),
  )
}

const leftoverTrip = (world: World, overlay: Overlay) => {
  const name = `phone: closing ${overlay.panel} with ${overlay.closer} leaves no entry behind`

  return attempt(name, () =>
    inCleanTab(world, PHONE, async (tab) => {
      await tab.go(world.url)

      for (let count = 0; count < 2; count += 1) {
        await openOverlay(tab, overlay)
        await tab.click(overlay.closer)

        if (await tab.isOnScreen(overlay.panel)) throw new Error(`${overlay.closer} did not close it`)
      }

      // Entry 0 is the blank tab and entry 1 the page: anything above is left over.
      const left = (await tab.entries()) - 1

      return judged(name, left > 0 ? `${String(left)} left: Back would do nothing that many times` : null, tab.errors)
    }),
  )
}

const loadTrip = (world: World) =>
  attempt('the page loads without errors', () =>
    inCleanTab(world, DESKTOP, async (tab) => {
      const shown = await tab.go(world.url)
      const isBlank = shown.lines.length === 0 && shown.controls.length === 0

      return judged('the page loads without errors', isBlank ? BLANK_HINT : null, tab.errors)
    }),
  )

const stateTrips = async (world: World): Promise<Trip[]> => {
  if (world.plan.steps.length === 0) return [skipped('reload and a shared link', 'no --do')]


  return [await typingTrip(world), await reloadTrip(world), ...(await linkTrips(world))]
}

// "Load more" often resets with a filter: with both, each is taken on a trip of its own.
const itemTrips = async (world: World): Promise<Trip[]> => {
  const { open, more, steps } = world.plan

  if (open === null) return [skipped('Back from an item', 'no --open')]


  const whole = await itemTrip(world, open)

  if (more === null || steps.length === 0) return [whole]


  const filtered = await itemTrip({ ...world, plan: { ...world.plan, more: null } }, open)

  return [whole, { ...filtered, name: 'Back from an item keeps the changed controls' }]
}

const phoneTrips = async (world: World): Promise<Trip[]> => {
  if (world.plan.overlays.length === 0) return [skipped('phone: Back with something open', 'no --overlay')]


  const trips: Trip[] = []

  for (const overlay of world.plan.overlays) trips.push(await closesTrip(world, overlay), await leftoverTrip(world, overlay))


  return trips
}

const takeAll = async (world: World): Promise<Trip[]> => {
  const loaded = await loadTrip(world)

  // A script that stopped half way breaks every trip: one cause, said once.
  if (loaded.state === 'fail') return [loaded]


  const noise = await noiseOf(world)
  const quiet = { ...world, noise }
  const ignored = noise.size === 0 ? [] : [skipped('text that changes on its own', `not compared: ${[...noise].slice(0, 3).join(' · ')}`)]

  return [loaded, ...ignored, ...(await stateTrips(quiet)), ...(await itemTrips(quiet)), ...(await phoneTrips(quiet))]
}

export const runTrips = async (plan: Plan): Promise<Result<Trip[]>> => {
  const executable = findBrowser(plan.browser)

  if (executable === null) return fail('no Chromium found: pass --browser <path>, set CHROME_PATH, or run "npx playwright install chromium"')


  const served = plan.local === null ? null : await serveLocal(plan.local)
  // The back/forward cache would bring the whole page back from memory and hide what it forgets.
  const browser = await launchBrowser(executable, 'nelcota-back-', ['--disable-features=BackForwardCache'])

  try {
    const root = await connectCdp(browser.wsUrl)
    const trips = await takeAll({ root, plan, url: served?.url ?? plan.url ?? '', noise: new Set() })

    root.close()

    return ok(trips)
  } finally {
    await browser.close()
    await served?.close()
  }
}
