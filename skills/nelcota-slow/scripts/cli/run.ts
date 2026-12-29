// Runs every use. The ones that only read go together; the ones that write follow one by one, while the slowest read,
// the answer that never comes, waits beside them.

import { BLANK_HINT, SHOWS_NOTHING } from '../kit/blank.ts'
import { findBrowser, launchBrowser } from '../kit/browser.ts'
import { connectCdp } from '../kit/cdp.ts'
import { fail, firstLine, ok, type Result } from '../kit/result.ts'
import { serveLocal } from '../kit/serve.ts'
import { startApp } from './app.ts'
import type { Plan } from './args.ts'
import { tryFailing, tryNever, tryOpening, tryOrder, tryRefresh, trySearch, tryWaiting } from './reads.ts'
import type { Shown } from './signs.ts'
import type { Tab } from './tab.ts'
import { skip, type Use, type Verdict } from './verdict.ts'
import { judgePictures, tryBlocker, tryWeak, weigh, type Weight } from './weight.ts'
import { enter, inCleanTab, readNormal, type Normal, type World } from './world.ts'
import { tryPress, trySaveFailing, trySaveFeedback, trySaveLost, trySaveThrice } from './writes.ts'

type Work = (tab: Tab) => Promise<Verdict>

// missing: the option without which it cannot be tried.
type Trial = { name: string; missing: string | null; work: Work }

const attempt = async (world: World, { name, missing, work }: Trial): Promise<Use> => {
  if (missing !== null) return { name, ...skip(`no ${missing}`) }

  try {
    return { name, ...(await inCleanTab(world, work)) }
  } catch (error) {
    return { name, state: 'fail', detail: firstLine(error) }
  }
}

const without = (value: string | null, option: string) => (value === null ? option : null)

const readTrials = (world: World, normal: Normal): Trial[] => {
  const { search, open, refresh } = world.plan

  return [
    { name: 'while the data is on its way, the page says so', missing: null, work: (tab) => tryWaiting(tab, world, normal) },
    { name: 'when the data does not come, it says so and can try again', missing: null, work: (tab) => tryFailing(tab, world, normal) },
    { name: 'typing on while a search is slow shows the last word', missing: without(search, '--search'), work: (tab) => trySearch(tab, world, normal) },
    { name: 'the item opened last is the one on the screen', missing: without(open, '--open'), work: (tab) => tryOrder(tab, world, normal) },
    { name: 'an item that is slow to open does not pass for the earlier one', missing: without(open, '--open'), work: (tab) => tryOpening(tab, world, normal) },
    { name: 'a refresh that fails keeps the rows and says so', missing: without(refresh, '--refresh'), work: (tab) => tryRefresh(tab, world) },
  ]
}

const loadTrials = (world: World, normal: Normal, { total, blockers }: Weight): Trial[] => [
  { name: 'there is something to read on a weak connection', missing: null, work: (tab) => tryWeak(tab, world, normal, total) },
  ...blockers.map((blocker) => ({ name: 'one file that does not come leaves the page readable', missing: null, work: (tab: Tab) => tryBlocker(tab, world, normal, blocker) })),
]

const writeTrials = (world: World): Trial[] => {
  const { save, presses } = world.plan
  // What the page says when a save works, so that it is never taken for the news of a failure.
  const said: Shown[] = []
  const missing = without(save, '--save')

  return [
    { name: 'pressing save answers at once', missing, work: (tab) => trySaveFeedback(tab, world, said) },
    { name: 'pressing save three times saves once', missing, work: (tab) => trySaveThrice(tab, world) },
    { name: 'a save that fails says so and keeps what was typed', missing, work: (tab) => trySaveFailing(tab, world, said) },
    { name: 'a save whose answer gets lost is not saved twice', missing, work: (tab) => trySaveLost(tab, world) },
    ...(presses.length === 0 ? [null] : presses).map((selector) => ({ name: `a change that fails is not shown as done${selector === null ? '' : ` (${selector})`}`, missing: without(selector, '--press'), work: (tab: Tab) => tryPress(tab, world, selector ?? '') })),
  ]
}

const inOrder = async (world: World, trials: readonly Trial[]) => {
  const uses: Use[] = []

  for (const trial of trials) uses.push(await attempt(world, trial))

  return uses
}

const tryEverything = async (world: World): Promise<Use[]> => {
  const isBlank = await inCleanTab(world, async (tab) => {
    await enter(tab, world)
    await tab.calm()

    return (await tab.evaluate(SHOWS_NOTHING)) === true
  })

  if (isBlank) throw new Error(BLANK_HINT)

  const [normal, weight] = await Promise.all([readNormal(world), inCleanTab(world, (tab) => weigh(tab, world))])

  const together = (trials: Trial[]) => Promise.all(trials.map((trial) => attempt(world, trial)))

  const never = attempt(world, { name: 'when no answer comes, it stops waiting', missing: null, work: (tab) => tryNever(tab, world, normal) })
  const [loads, reads] = await Promise.all([together(loadTrials(world, normal, weight)), together(readTrials(world, normal))])
  const writes = await inOrder(world, writeTrials(world))

  return [...loads, { name: 'pictures come in the size they are shown', ...judgePictures(weight) }, ...reads, await never, ...writes]
}

const runInBrowser = async (plan: Plan, executable: string): Promise<Use[]> => {
  const served = plan.local === null ? null : await serveLocal(plan.local)
  const browser = await launchBrowser(executable, 'nelcota-slow-')

  try {
    const root = await connectCdp(browser.wsUrl)
    const uses = await tryEverything({ root, plan, url: served?.url ?? plan.url ?? '' })

    root.close()

    return uses
  } finally {
    await browser.close()
    await served?.close()
  }
}

export const runUses = async (plan: Plan): Promise<Result<Use[]>> => {
  const executable = findBrowser(plan.browser)

  if (executable === null) {
    return fail(
      'no Chromium found: pass --browser <path>, set CHROME_PATH, or run "npx playwright install chromium"',
    )
  }

  if (plan.start === null || plan.url === null) return ok(await runInBrowser(plan, executable))


  const app = await startApp(plan.start, plan.url)

  if (!app.ok) return app

  try {
    return ok(await runInBrowser(plan, executable))
  } finally {
    app.value.stop()
  }
}
