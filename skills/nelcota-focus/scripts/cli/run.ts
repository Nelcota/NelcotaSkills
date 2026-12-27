// Runs the audit: one browser session, every viewport, the Tab walk, the openers, the screenshot.

import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import type { OrderCause, StaticFinding } from '../probe/types.ts'
import { BLANK_HINT, frameNotes, SHOWN_FRAMES, SHOWS_NOTHING } from '../kit/blank.ts'
import { findBrowser, launchBrowser, listTargets, pickTarget, type Target } from '../kit/browser.ts'
import { connectCdp } from '../kit/cdp.ts'
import { isHopeless } from '../kit/load.ts'
import { fail, firstLine, isRecord, ok, type Result } from '../kit/result.ts'
import { servePage } from '../kit/serve.ts'
import { testActivation } from './activate.ts'
import { groupFindings, type Observation } from './findings.ts'
import { clickHandlerOf } from './handlers.ts'
import { backwardPairs, walkObservations, type OrderJump } from './observe.ts'
import { testOpeners } from './openers.ts'
import { openPage, type Page } from './page.ts'
import type { Plan, Viewport } from './plan.ts'
import { listRemovers, testRemovals } from './removal.ts'
import { askedOf, buildReport, failedRun, toRunReport, type Report, type RunReport } from './report.ts'
import { buildSnippet } from './snippet.ts'
import type { Stop, Walk } from './walk.ts'
import { walkBack, walkTabs } from './walk.ts'

type Session = { page: Page; url: string; close: () => Promise<void> }

// Screenshots stop at a few screens: a long feed would make an image nobody reads.
const MAX_SHOT_SCREENS = 4

const loadPage = async (page: Page, url: string) => {
  await page.navigate(url)
  await page.evaluate(buildSnippet())
}

const noTabMessage = (http: string, tab: string | null) => (tab === null ? `no tab to audit at ${http}` : `no tab whose URL contains "${tab}"`)

// The user's own tab is brought to the front, and given back at the end with its viewport and styles restored.
const drive = async (target: Target, attached: boolean, stop: () => Promise<void>) => {
  const cdp = await connectCdp(target.webSocketDebuggerUrl)
  const page = await openPage(cdp, attached ? 'user' : 'audit')

  if (attached) await cdp.send('Page.bringToFront')


  const close = async () => {
    if (attached) await page.reset().catch(() => undefined)

    cdp.close()
    await stop()
  }

  return { page, close }
}

const attach = async (http: string, plan: Plan, stop: () => Promise<void>, attached: boolean): Promise<Result<Session>> => {
  const target = pickTarget(await listTargets(http), plan.tab, attached ? plan.target : null)
  const url = plan.target ?? target?.url ?? null

  if (target === null || url === null) {
    await stop()

    return fail(noTabMessage(http, plan.tab))
  }

  return ok({ ...(await drive(target, attached, stop)), url })
}

const openSession = async (plan: Plan): Promise<Result<Session>> => {
  if (plan.cdp !== null) {
    const http = plan.cdp.replace(/\/+$/, '')
    const reachable = await fetch(`${http}/json/version`).then((response) => response.ok, () => false)

    if (!reachable) return fail(`nothing answers at ${http}: start Chrome with --remote-debugging-port=9222 and its own --user-data-dir`)


    return attach(http, plan, () => Promise.resolve(), true)
  }

  const executable = findBrowser(plan.browser)

  if (executable === null) return fail('no Chromium found: pass --browser <path>, set CHROME_PATH, or run "npx playwright install chromium"')


  const browser = await launchBrowser(executable, 'nelcota-focus-')
  const served = await servePage(plan.target)

  const stop = async () => {
    await browser.close()
    await served.close()
  }

  return attach(browser.http, { ...plan, target: served.url }, stop, false).catch(async (error: unknown) => {
    await stop()

    throw error
  })
}

const STATIC_RULES = new Set(['unreachable', 'positive-tabindex'])

const isStatic = (value: unknown): value is StaticFinding => isRecord(value) && STATIC_RULES.has(String(value['rule'])) && typeof value['key'] === 'number' && typeof value['sel'] === 'string'

const isOrderCause = (value: unknown): value is OrderCause => isRecord(value) && typeof value['sel'] === 'string' && typeof value['decl'] === 'string'

const staticFindings = async (page: Page, scope: string): Promise<StaticFinding[]> => {
  const found = await page.evaluate(`globalThis.__focus.statics(${JSON.stringify(scope)})`)

  return Array.isArray(found) ? found.filter(isStatic) : []
}

// A hand cursor promises a click; the browser says who would answer it. Nobody listening is decoration.
const staticObservation = async (page: Page, { rule, key, sel, cause }: StaticFinding): Promise<Observation[]> => {
  if (rule !== 'unreachable') return [{ rule, sel, cause }]


  const handler = await clickHandlerOf(page, key, true)

  if (handler === 'none') return []

  if (handler === 'above') return [{ rule, sel, sev: 'warn', cause: `${cause ?? ''}: it shows a hand cursor, and only an ancestor handles clicks; check whether it acts` }]


  return [{ rule, sel, cause: `${cause ?? ''}, with a click handler` }]
}

const judgeStatics = async (page: Page, statics: StaticFinding[]) => {
  const kept: StaticFinding[] = []
  const observations: Observation[] = []

  for (const entry of statics) {
    const seen = await staticObservation(page, entry)

    if (seen.length > 0) kept.push(entry)

    observations.push(...seen)
  }

  return { kept, observations }
}

// A page of plain text has no stop and that is fine; one that shows nothing at all was not audited.
const checkNotBlank = async (page: Page) => {
  if ((await page.evaluate(SHOWS_NOTHING)) === true) throw new Error(`nothing to press, ${BLANK_HINT}`)
}

const ringCauses = async (page: Page, stops: Stop[]) => {
  const causes = new Map<number, string | null>()

  for (const stop of stops.filter((entry) => entry.ring === 'none')) {
    const cause = await page.evaluate(`globalThis.__focus.ringCause(${String(stop.key)})`)

    causes.set(stop.key, typeof cause === 'string' ? cause : null)
  }

  return causes
}

const orderJumps = async (page: Page, stops: Stop[]): Promise<OrderJump[]> => {
  const jumps: OrderJump[] = []

  for (const pair of backwardPairs(stops)) {
    const cause = await page.evaluate(`globalThis.__focus.orderCause(${String(pair.from.key)}, ${String(pair.to.key)})`)

    if (isOrderCause(cause)) jumps.push({ ...pair, cause })
  }

  return jumps
}

type Shot = { walk: Walk; observations: Observation[]; statics: StaticFinding[]; path: string; height: number }

const drawShot = async (page: Page, shot: Shot) => {
  const flagged = new Set(shot.observations.map((observation) => observation.sel))
  const marks = shot.walk.stops.map((stop) => ({ n: stop.n, box: stop.mark, bad: flagged.has(stop.sel) }))
  const misses = shot.statics.map((entry) => entry.box)

  await page.evaluate(`window.scrollTo(0, 0); globalThis.__focus.draw(${JSON.stringify(marks)}, ${JSON.stringify(misses)})`)
  await page.screenshot(shot.path, MAX_SHOT_SCREENS * shot.height)
  await page.evaluate('globalThis.__focus.clear()')
}

const pressControls = async (page: Page, url: string, plan: Plan) => {
  const reload = () => loadPage(page, url)

  const opened = plan.openers ? await testOpeners(page, reload, plan.opener) : []
  const activation = plan.activate ? await testActivation(page, reload, plan) : { observations: [], untried: 0 }

  const removal = await testRemovals(page, reload, plan)

  return { observations: [...opened, ...activation.observations, ...removal.observations], untried: activation.untried, unproven: removal.unproven }
}

const lostNotes = (lost: number) => (lost > 0 ? [`${String(lost)} tab stop${lost === 1 ? ' was' : 's were'} not judged: the page replaced the element while it had focus`] : [])

type Pressed = Awaited<ReturnType<typeof pressControls>>

// What the run did, and the parts it had to leave out.
const countsOf = (walk: Walk, pressed: Pressed, removers: Awaited<ReturnType<typeof listRemovers>>, notes: string[]) => ({
  stops: walk.stops.length,
  ending: walk.ending,
  ...(pressed.untried > 0 ? { untried: pressed.untried } : {}),
  ...(removers === null ? {} : { removers }),
  ...(notes.length > 0 ? { notes } : {}),
  ...(pressed.unproven.length > 0 ? { unproven: pressed.unproven } : {}),
})

const auditOne = async (session: Session, plan: Plan, viewport: Viewport): Promise<RunReport> => {
  const vp = `${String(viewport.width)}x${String(viewport.height)}`
  const { page, url } = session

  try {
    await page.setViewport(viewport.width, viewport.height)
    await loadPage(page, url)
    await checkNotBlank(page)

    const statics = await judgeStatics(page, await staticFindings(page, plan.scope))
    const walk = await walkTabs(page, plan.maxStops)
    const jumps = await orderJumps(page, walk.stops)
    const seen = [...statics.observations, ...walkObservations(walk, await ringCauses(page, walk.stops), jumps, await walkBack(page, walk))]
    const shot = plan.shots ? join(plan.out, `${viewport.name}.png`) : null

    if (shot !== null) await drawShot(page, { walk, observations: seen, statics: statics.kept, path: shot, height: viewport.height })

    const notes = [...frameNotes(await page.evaluate(SHOWN_FRAMES)), ...lostNotes(walk.lost)]
    const removers = await listRemovers(page, plan)
    const pressed = await pressControls(page, url, plan)
    const report = toRunReport(viewport.name, vp, countsOf(walk, pressed, removers, notes), groupFindings([...seen, ...pressed.observations]))

    return shot === null ? report : { ...report, shot }
  } catch (error) {
    return failedRun(viewport.name, vp, firstLine(error))
  }
}

export type AuditResult = { ok: true; value: Report } | { ok: false; error: string }

export const runAudit = async (plan: Plan): Promise<AuditResult> => {
  mkdirSync(plan.out, { recursive: true })

  const session = await openSession(plan).catch((error: unknown) => fail<Session>(firstLine(error)))

  if (!session.ok) return { ok: false, error: session.error }


  const runs: RunReport[] = []

  try {
    for (const viewport of plan.viewports) {
      runs.push(await auditOne(session.value, plan, viewport))

      if (isHopeless(runs.at(-1)?.error ?? '')) break
    }
  } finally {
    await session.value.close()
  }

  return { ok: true, value: buildReport(plan.label, askedOf(plan), runs) }
}
