// Finds what there is to click and clicks it, a few tabs at a time.

import type { Thing } from '../probe/types.ts'
import { BLANK_HINT, frameNotes, SHOWN_FRAMES, SHOWS_NOTHING } from '../kit/blank.ts'
import { findBrowser, launchBrowser } from '../kit/browser.ts'
import { connectCdp } from '../kit/cdp.ts'
import { fail, firstLine, ok, type Result } from '../kit/result.ts'
import { serveLocal } from '../kit/serve.ts'
import type { Plan } from './args.ts'
import { isEmptyLink, tryThing, type Outcome } from './trial.ts'
import { createWorld, enter, inCleanTab, type World } from './world.ts'

export type Run = { outcomes: Outcome[]; outside: number; over: number; notes: string[] }

const TABS = 4
const UNTRIED = 'could not be tried'

// Another site, the mail program or the phone: the click works by itself, and there is nothing of this app to see.
const leadsOutside = ({ href, rawHref }: Thing, url: string) => {
  if (href === null || rawHref === null || isEmptyLink(rawHref)) return false

  return !URL.canParse(href) || new URL(href).origin !== new URL(url).origin
}

// One of each kind first, then the second of each: a long list never takes the turn of the rest.
export const inTurns = (things: readonly Thing[]) => {
  const turns = new Map<string, number>()

  return things
    .map((thing) => {
      const turn = turns.get(thing.group) ?? 0

      turns.set(thing.group, turn + 1)

      return { thing, turn }
    })
    .toSorted((a, b) => a.turn - b.turn)
    .map(({ thing }) => thing)
}

const tryAll = async (world: World, things: Thing[]) => {
  const outcomes: Outcome[] = []
  const waiting = [...things]

  const work = async () => {
    for (let thing = waiting.shift(); thing !== undefined; thing = waiting.shift()) {
      const current = thing

      outcomes.push(await tryThing(world, current).catch((error: unknown): Outcome => ({ thing: current, state: 'look', detail: `${UNTRIED}: ${firstLine(error)}` })))
    }
  }

  await Promise.all(Array.from({ length: TABS }, work))

  const [first] = outcomes

  // Not one click made: the run failed, and must not pass for a page where nothing is wrong.
  if (first !== undefined && outcomes.every(({ detail }) => detail.startsWith(UNTRIED))) throw new Error(first.detail)

  return outcomes.toSorted((a, b) => things.indexOf(a.thing) - things.indexOf(b.thing))
}

const clickPage = async (world: World): Promise<Run> => {
  const { things, notes, url } = await inCleanTab(world, async (tab) => {
    const found = await enter(tab, world)

    if ((await tab.evaluate(SHOWS_NOTHING)) === true) throw new Error(BLANK_HINT)

    return { things: found, notes: frameNotes(await tab.evaluate(SHOWN_FRAMES)), url: String(await tab.evaluate('location.href')) }
  })
  const inside = things.filter((thing) => !leadsOutside(thing, url))
  const chosen = inTurns(inside).slice(0, world.plan.limit)

  return { outcomes: await tryAll(world, chosen), outside: things.length - inside.length, over: inside.length - chosen.length, notes }
}

export const clickEverything = async (plan: Plan): Promise<Result<Run>> => {
  const executable = findBrowser(plan.browser)

  if (executable === null) return fail('no Chromium found: pass --browser <path>, set CHROME_PATH, or run "npx playwright install chromium"')

  const served = plan.local === null ? null : await serveLocal(plan.local)
  const browser = await launchBrowser(executable, 'nelcota-clicks-')

  try {
    const root = await connectCdp(browser.wsUrl)
    const run = await clickPage(await createWorld(root, plan, served?.url ?? plan.url ?? ''))

    root.close()

    return ok(run)
  } finally {
    await browser.close()
    await served?.close()
  }
}
