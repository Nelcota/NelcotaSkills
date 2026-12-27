// Runs the audit: one browser session, every viewport in every color scheme, the scan, the causes, the screenshot.

import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { findBrowser, launchBrowser, listTargets, pickTarget, type Target } from '../kit/browser.ts'
import { frameNotes, SHOWN_FRAMES } from '../kit/blank.ts'
import { connectCdp } from '../kit/cdp.ts'
import { isHopeless } from '../kit/load.ts'
import { fail, firstLine, isRecord, ok, type Result } from '../kit/result.ts'
import { servePage } from '../kit/serve.ts'
import type { Box } from '../probe/types.ts'
import { causeFinder } from './cause.ts'
import { buildFindings, type Finding } from './findings.ts'
import { checkWasRead, openState } from './open.ts'
import { openPage, type Page, type Scheme } from './page.ts'
import { auditPaper } from './paper.ts'
import type { Plan, Viewport } from './plan.ts'
import { buildReport, failedRun, sameRun, toRunReport, type Report, type RunReport } from './report.ts'
import { scanPage, type Measured } from './scan.ts'
import { buildSnippet } from './snippet.ts'

type Session = { page: Page; url: string; close: () => Promise<void> }

// Screenshots stop at a few screens: a long feed would make an image nobody reads.
const MAX_SHOT_SCREENS = 4

const loadPage = async (page: Page, url: string, plan: Plan) => {
  await page.navigate(url)
  await page.evaluate(buildSnippet())
  await openState(page, plan)
  await page.evaluate(`globalThis.__contrast.collect(${JSON.stringify(plan.scope)})`)
}

const noTabMessage = (http: string, tab: string | null) => (tab === null ? `no tab to audit at ${http}` : `no tab whose URL contains "${tab}"`)

// The user's own tab is brought to the front, and given back at the end with its viewport and scheme restored.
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


  const browser = await launchBrowser(executable, 'nelcota-contrast-')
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

const isBox = (value: unknown): value is Box => isRecord(value) && ['x', 'y', 'w', 'h'].every((key) => typeof value[key] === 'number')

const drawShot = async (page: Page, marks: Array<{ key: number; label: string }>, path: string, height: number) => {
  const boxes = await Promise.all(marks.map(async (mark) => ({ label: mark.label, box: await page.evaluate(`globalThis.__contrast.pageBoxOf(${String(mark.key)})`) })))
  const drawn = boxes.flatMap((mark) => (isBox(mark.box) ? [{ label: mark.label, box: mark.box }] : []))

  await page.evaluate(`window.scrollTo(0, 0); globalThis.__contrast.draw(${JSON.stringify(drawn)})`)
  await page.screenshot(path, MAX_SHOT_SCREENS * height)
  await page.evaluate('globalThis.__contrast.clear()')
}

type RunName = { run: string; vp: string; scheme: Scheme }

const nameOf = (viewport: Viewport, scheme: Scheme): RunName => ({
  run: scheme === 'light' ? viewport.name : `${viewport.name}-dark`,
  vp: `${String(viewport.width)}x${String(viewport.height)}`,
  scheme,
})

type Light = { first: Buffer | null }

type Job = { session: Session; plan: Plan; viewport: Viewport; scheme: Scheme }

// With no --scheme, a dark run whose first screen is the light one pixel for pixel would only repeat it.
const isSameAsLight = async (job: Job, light: Light) => {
  if (job.scheme !== 'dark' || !job.plan.autoDark || light.first === null) return false


  return light.first.equals(await job.session.page.capture())
}

// The paper is one size, whatever the screen: it is read once for each theme.
const paperOf = async ({ session, plan, viewport, scheme }: Job) => (viewport === plan.viewports[0] ? auditPaper(session.page, scheme, plan.level) : [])

const findingsOf = async (page: Page, measured: Measured[], paper: Finding[]) => {
  const finder = await causeFinder(page)

  try {
    return await buildFindings(measured, finder.find, paper)
  } finally {
    await finder.dispose()
  }
}

// A blank page, a login wall or a loading veil over everything leaves nothing to read: a failed run, not a clean one.
const checkSomethingWasRead = (read: number, scope: string, frames: string[]) => {
  if (read === 0) throw new Error([`nothing to read in ${scope}: the page may be empty, still loading, covered, or behind a login`, ...frames].join('; '))
}

// What the limit left out is said, or a long page would read as clean past its first screens.
const missedNotes = (missed: number) => (missed > 0 ? [`${String(missed)} more screen${missed === 1 ? '' : 's'} not read: raise --max-screens`] : [])

const plural = (count: number, one: string, many: string) => `${String(count)} ${count === 1 ? one : many}`

// What these pictures say was not checked: said here, so a zero is not read as a pass for them.
const pictureNotes = (unread: unknown) => {
  const count = (name: string) => (isRecord(unread) && typeof unread[name] === 'number' ? unread[name] : 0)

  const canvas = count('canvas')
  const larger = count('larger')

  return [
    ...(canvas > 0 ? [`${plural(canvas, 'canvas', 'canvases')}: words drawn inside are not read, check by eye`] : []),
    ...(larger > 0 ? [`${plural(larger, 'picture', 'pictures')} larger than the screen not judged, check by eye`] : []),
  ]
}

const measureRun = async (job: Job, light: Light, name: RunName): Promise<RunReport> => {
  const { page } = job.session
  const scan = await scanPage(page, job.plan)

  await checkWasRead(page, job.plan.expect, new Set(scan.measured.map((entry) => entry.key)))

  const frames = frameNotes(await page.evaluate(SHOWN_FRAMES))

  checkSomethingWasRead(scan.measured.length, job.plan.scope, frames)

  const notes = [...frames, ...missedNotes(scan.missed), ...pictureNotes(await page.evaluate('globalThis.__contrast.unreadPictures()'))]

  const { findings, marks } = await findingsOf(page, scan.measured, await paperOf(job))
  const shot = job.plan.shots ? join(job.plan.out, `${name.run}.png`) : null

  if (job.scheme === 'light') light.first = scan.first

  if (shot !== null) await drawShot(page, marks, shot, job.viewport.height)

  const report = toRunReport(name, { checked: scan.measured.length, unseen: scan.unseen, screens: scan.screens, ...(notes.length > 0 ? { notes } : {}) }, findings)

  return shot === null ? report : { ...report, shot }
}

const auditOne = async (job: Job, light: Light): Promise<RunReport> => {
  const name = nameOf(job.viewport, job.scheme)
  const { page, url } = job.session

  try {
    await page.setViewport(job.viewport.width, job.viewport.height)
    await page.setScheme(job.scheme)
    await loadPage(page, url, job.plan)

    return (await isSameAsLight(job, light)) ? sameRun(name) : await measureRun(job, light, name)
  } catch (error) {
    return failedRun(name, firstLine(error))
  }
}

export type AuditResult = { ok: true; value: Report } | { ok: false; error: string }

const auditAll = async (session: Session, plan: Plan) => {
  const runs: RunReport[] = []

  for (const viewport of plan.viewports) {
    const light: Light = { first: null }

    for (const scheme of plan.schemes) {
      runs.push(await auditOne({ session, plan, viewport, scheme }, light))

      if (isHopeless(runs.at(-1)?.error ?? '')) return runs
    }
  }

  return runs
}

export const runAudit = async (plan: Plan): Promise<AuditResult> => {
  mkdirSync(plan.out, { recursive: true })

  const session = await openSession(plan).catch((error: unknown) => fail<Session>(firstLine(error)))

  if (!session.ok) return { ok: false, error: session.error }


  try {
    return { ok: true, value: buildReport(plan.label, plan, await auditAll(session.value, plan)) }
  } finally {
    await session.value.close()
  }
}
