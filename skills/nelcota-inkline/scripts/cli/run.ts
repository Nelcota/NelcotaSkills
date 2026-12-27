// Runs the audit: one session, every breakpoint × scenario, the probe in the page, culprits traced to CSS.

import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import type { ProbeResult } from '../probe/types.ts'
import { findBrowser, launchBrowser, listTargets, pickTarget } from '../kit/browser.ts'
import { frameNotes, SHOWN_FRAMES } from '../kit/blank.ts'
import { connectCdp, type Cdp } from '../kit/cdp.ts'
import { isDead, isHopeless } from '../kit/load.ts'
import type { Breakpoint, Scenario } from './config.ts'
import { openPage, type Page } from './page.ts'
import type { Plan } from './plan.ts'
import { buildReport, failedRun, fileNameOf, runName, toRunReport, type Report, type RunReport } from './report.ts'
import { fail, firstLine, isRecord, ok, type Result } from '../kit/result.ts'
import { servePage } from '../kit/serve.ts'
import { enrichCauses, watchSheets } from './rules.ts'
import { buildSnippet } from './snippet.ts'

type Session = { page: Page; cdp: Cdp; sheets: ReturnType<typeof watchSheets>; attached: boolean; base: string | null; dirty: boolean; close: () => Promise<void> }

// Screenshots stop at a few screens: a long feed would make an image nobody reads.
const MAX_SHOT_SCREENS = 4

const noTabMessage = (http: string, plan: Plan) => {
  if (plan.tab !== null) return `no tab whose URL contains "${plan.tab}"`

  if (plan.target !== null) return `no tab open on ${plan.target} at ${http}: open it there, or pass --tab`


  return `no open tab at ${http}`
}

// A scenario URL can be relative to the audited page ("/settings") or a full URL; null when it cannot be resolved.
export const scenarioUrl = (url: string, base: string | null): string | null => {
  if (URL.canParse(url)) return url


  return base !== null && URL.canParse(url, base) ? new URL(url, base).href : null
}

export const unresolvedScenario = (scenarios: Scenario[], base: string | null) => scenarios.find((scenario) => scenario.url !== null && scenarioUrl(scenario.url, base) === null) ?? null

const ensureProbe = async (page: Page, snippet: string) => {
  const present = (await page.evaluate('typeof globalThis.__inkline === "object"')) === true

  if (!present) await page.evaluate(snippet)
}

const NEXT_FRAME = 'new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))'

// The user's tab back as they had it: no emulated viewport or media, motion unfrozen. With --overlay the lines are
// drawn again at that size: the last run laid them out for the emulated viewport, where nothing sits any more.
export const restoreTab = async (page: Page, probe: Plan['probe'], overlay: boolean) => {
  await page.reset()

  if (!overlay) return


  await page.evaluate(NEXT_FRAME)
  await ensureProbe(page, buildSnippet())
  await page.evaluate(`globalThis.__inkline.run(${JSON.stringify({ ...probe, overlay: true })})`)
}

const attach = async (http: string, plan: Plan, attached: boolean, stop: () => Promise<void>): Promise<Result<Session>> => {
  // A launched browser has one blank tab to use; an attached one has the user's tabs to choose from.
  const target = pickTarget(await listTargets(http), plan.tab, attached ? plan.target : null)

  if (target === null) {
    await stop()

    return fail(noTabMessage(http, plan))
  }

  // With --cdp and no URL, relative scenario URLs resolve against the tab as it is open now.
  const base = plan.target ?? target.url
  const unresolved = unresolvedScenario(plan.scenarios, base)

  if (unresolved !== null) {
    await stop()

    return fail(`scenario "${unresolved.name}" has the relative url "${unresolved.url ?? ''}" and ${base} is no page to resolve it against: give a full URL or the page to audit`)
  }

  const cdp = await connectCdp(target.webSocketDebuggerUrl)
  const sheets = watchSheets(cdp)
  const page = await openPage(cdp, attached ? 'user' : 'audit').catch((error: unknown) => {
    cdp.close()

    throw error
  })

  if (attached) await cdp.send('Page.bringToFront')


  const close = async () => {
    if (attached) await restoreTab(page, plan.probe, plan.overlay).catch(() => undefined)

    cdp.close()
    await stop()
  }

  return ok({ page, cdp, sheets, attached, base, dirty: false, close })
}

const noBrowserMessage = (named: string | null) => {
  const path = named ?? process.env['CHROME_PATH'] ?? ''

  if (path !== '') return `no browser executable at ${path}`


  return 'no Chromium found: pass --browser <path>, set CHROME_PATH, or run "npx playwright install chromium"'
}

const openSession = async (plan: Plan, stopServing: () => Promise<void>): Promise<Result<Session>> => {
  if (plan.cdp !== null) {
    const http = plan.cdp.replace(/\/+$/, '')
    const reachable = await fetch(`${http}/json/version`).then((response) => response.ok, () => false)

    if (!reachable) return fail(`nothing answers at ${http}: start Chrome with --remote-debugging-port=9222 and its own --user-data-dir`)


    return attach(http, plan, true, () => Promise.resolve())
  }

  const executable = findBrowser(plan.browser)

  if (executable === null) return fail(noBrowserMessage(plan.browser))


  const browser = await launchBrowser(executable, 'nelcota-inkline-')

  const stop = async () => {
    await browser.close()
    await stopServing()
  }

  // A launched browser that cannot be driven is closed here, or its process would keep the run alive.
  return attach(browser.http, plan, false, stop).catch(async (error: unknown) => {
    await stop()

    throw error
  })
}

// The parts of the probe's answer the audit reads before it trusts the rest.
const isProbeResult = (value: unknown): value is ProbeResult =>
  isRecord(value) && value['v'] === 1 && typeof value['items'] === 'number' && Array.isArray(value['clusters']) && isRecord(value['sum']) && isRecord(value['scale'])

const prepare = async (session: Session, plan: Plan, breakpoint: Breakpoint, scenario: Scenario) => {
  const { page } = session
  const restoreUrl = session.dirty && session.base !== null ? session.base : null
  const url = scenario.url === null ? (plan.target ?? restoreUrl) : (scenarioUrl(scenario.url, session.base) ?? scenario.url)

  await page.setViewport(breakpoint.width, breakpoint.height)
  await page.setMedia(scenario.colorScheme)

  if (url !== null) {
    await page.navigate(url)
    session.dirty = scenario.url !== null
  }

  for (const step of scenario.steps) {
    session.dirty = true
    await page.act(step)
  }

  await page.settle()
}

// Every limit is in screen pixels: on a zoomed page a small miss falls outside them.
const PAGE_ZOOM = 'document.body?.currentCSSZoom ?? 1'

const zoomNotes = (zoom: unknown) => (typeof zoom === 'number' && zoom !== 1 ? [`the page is drawn with zoom: ${String(zoom)}, which hides small misses: measure it with zoom: 1`] : [])

const measure = async (session: Session, plan: Plan, name: string, screenHeight: number): Promise<{ result: ProbeResult; notes: string[]; shot: string | null }> => {
  const options = { ...plan.probe, overlay: plan.shots || plan.overlay }

  await ensureProbe(session.page, buildSnippet())

  const result = await session.page.evaluate(`globalThis.__inkline.run(${JSON.stringify(options)})`)

  if (!isProbeResult(result)) throw new Error('the probe returned no result')

  // A blank page or a login wall has no icon or text to measure: that is a failed run, not a clean one.
  const notes = [...frameNotes(await session.page.evaluate(SHOWN_FRAMES)), ...zoomNotes(await session.page.evaluate(PAGE_ZOOM))]

  if (result.items === 0) throw new Error([`nothing to measure in ${plan.probe.scope}: the page may be empty, still loading, or behind a login`, ...notes].join('; '))

  await enrichCauses(session.cdp, result.clusters, session.sheets)

  const shot = plan.shots ? join(plan.out, `${fileNameOf(name)}.png`) : null

  if (shot !== null) await session.page.screenshot(shot, MAX_SHOT_SCREENS * screenHeight)

  if (!(session.attached && plan.overlay)) await session.page.evaluate('globalThis.__inkline.clear()')


  return { result, notes, shot }
}

const auditOne = async (session: Session, plan: Plan, breakpoint: Breakpoint, scenario: Scenario): Promise<RunReport> => {
  const name = runName(scenario.name, breakpoint.name)
  const vp = `${String(breakpoint.width)}x${String(breakpoint.height)}`

  try {
    await prepare(session, plan, breakpoint, scenario)

    const { result, notes, shot } = await measure(session, plan, name, breakpoint.height)
    const report = { ...toRunReport(name, vp, result), ...(notes.length > 0 ? { notes } : {}) }

    return shot === null ? report : { ...report, shot }
  } catch (error) {
    return failedRun(name, vp, firstLine(error))
  }
}

// Every selector the plan hands to the page: --scope, --ignore and the scenario steps.
const SELECTOR_STEPS = new Set(['click', 'hover', 'focus', 'waitFor'])

export const selectorsOf = (plan: Pick<Plan, 'probe' | 'scenarios'>) => [
  plan.probe.scope,
  ...plan.probe.ignore,
  ...plan.scenarios.flatMap((scenario) => scenario.steps.flatMap((step) => Object.entries(step).flatMap(([key, value]) => (SELECTOR_STEPS.has(key) && typeof value === 'string' ? [value] : [])))),
]

// The first selector the browser cannot parse, or null. It is a mistake in the command or the config, found once
// before any run, rather than the same error repeated by every run as if the page had failed.
export const invalidSelector = async (page: Page, selectors: string[]): Promise<string | null> => {
  const found = await page.evaluate(`(() => {
    const fragment = document.createDocumentFragment()
    for (const selector of ${JSON.stringify(selectors)}) {
      try { fragment.querySelector(selector) } catch { return selector }
    }
    return null
  })()`)

  return typeof found === 'string' ? found : null
}

// usage: the plan itself is wrong (exit 2), not the browser or the page (exit 3).
export type AuditResult = { ok: true; value: Report } | { ok: false; error: string; usage: boolean }

// A tab that died, or a page no scenario could open, is not tried again at every size.
const auditAll = async (session: Session, plan: Plan) => {
  const runs: RunReport[] = []

  for (const breakpoint of plan.breakpoints) {
    for (const scenario of plan.scenarios) {
      runs.push(await auditOne(session, plan, breakpoint, scenario))

      if (isDead(runs.at(-1)?.error ?? '')) return runs
    }

    if (runs.every((run) => isHopeless(run.error ?? ''))) return runs
  }

  return runs
}

export const runAudit = async (asked: Plan): Promise<AuditResult> => {
  mkdirSync(asked.out, { recursive: true })

  // The user's own tab stays at its address: only a page opened by the audit is served.
  const served = await servePage(asked.cdp === null ? asked.target : null)
  const plan = { ...asked, target: served.url ?? asked.target }
  const session = await openSession(plan, served.close).catch((error: unknown) => fail<Session>(firstLine(error)))

  if (!session.ok) {
    await served.close()

    return { ok: false, error: session.error, usage: false }
  }


  const invalid = await invalidSelector(session.value.page, selectorsOf(plan)).catch(() => null)

  if (invalid !== null) {
    await session.value.close()

    return { ok: false, error: `not a valid CSS selector: ${invalid}`, usage: true }
  }

  try {
    return { ok: true, value: buildReport(plan.label, await auditAll(session.value, plan)) }
  } finally {
    await session.value.close()
  }
}
