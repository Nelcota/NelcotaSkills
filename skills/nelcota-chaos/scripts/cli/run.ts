// Runs the audit: every route × viewport, the baseline first, then each scenario; the probe measures in the page,
// causes are traced to CSS, and runs with findings get an annotated 2x screenshot. The baseline loads the page
// cold; the content scenarios then reuse it, each one undone before the next, and only the scenarios that change
// the network or leave the page changed load it again. Viewports run one after another in one tab: tabs side by
// side would share the CPU and distort the layout shift and timing measurements.

import { mkdirSync } from 'node:fs'
import { isAbsolute, join, relative } from 'node:path'

import type { DrawOptions, ExtraMark, ProbeOptions, ProbeResult, RawGroup, Snapshot } from '../probe/types.ts'
import { prepare, reopenPopup } from './actions.ts'
import type { NetCounts } from './network.ts'
import { sleep, TOUCH_WIDTH } from './page.ts'
import { watchedLoad } from './jumps.ts'
import { recordOf, viewportName, type Plan, type Viewport } from './plan.ts'
import { buildReport, createRegistry } from './merge.ts'
import { fileStem } from './names.ts'
import { sumOf, type Report, type RunResult } from './report.ts'
import { BLANK_HINT, frameNotes, SHOWN_FRAMES, SHOWS_NOTHING } from '../kit/blank.ts'
import { isDead, isHopeless } from '../kit/load.ts'
import { fail, firstLine, isRecord, ok, type Result } from '../kit/result.ts'
import { enrichCauses } from './rules.ts'
import { runtimeGroups } from './runtime.ts'
import { canReusePage, executionOrder, isUndoable, scenarioOf, type NetMode, type Scenario } from './scenarios.ts'
import { openSession, type Session } from './session.ts'

// Relative to where the command ran when inside it, absolute otherwise: a path the agent can open either way.
const displayPath = (file: string) => {
  const inside = relative(process.cwd(), file)

  return (inside.startsWith('..') || isAbsolute(inside) ? file : inside).split('\\').join('/')
}

// Screenshots stop at a few screens: a long feed would make an image nobody reads.
const MAX_SHOT_SCREENS = 4

type Context = { route: string; viewport: Viewport; scenario: Scenario; baseline: Snapshot | null; url: string; name: string; place: string }

type Registry = ReturnType<typeof createRegistry>

type RuntimeEntry = ReturnType<Session['runtime']['entries']>[number]

// The page one route and viewport left: clean when it shows what a fresh load shows. Errors logged while it loaded
// count for every run that reuses it, as they would if each run loaded it again.
type PlaceState = { isClean: boolean; loadEntries: RuntimeEntry[] }

const isProbeResult = (value: unknown): value is ProbeResult => isRecord(value) && value['v'] === 1 && Array.isArray(value['groups'])

const isSnapshot = (value: unknown): value is Snapshot => isRecord(value) && Array.isArray(value['texts']) && Array.isArray(value['collections'])

// A scenario that found nothing to break is skipped, never counted as a pass.
const NO_DATA = 'the page made no data requests'

const NEEDS: Partial<Record<NetMode, [keyof NetCounts, string]>> = {
  empty: ['rewritten', 'no JSON data in the responses to rewrite'],
  'empty-fields': ['rewritten', 'no JSON data in the responses to rewrite'],
  slow: ['data', NO_DATA],
  error: ['data', NO_DATA],
  offline: ['data', NO_DATA],
  media: ['failed', 'the page loaded no images'],
}

const FAILING: ReadonlySet<NetMode> = new Set(['error', 'offline', 'media'])

const skipReason = (scenario: Scenario, counts: NetCounts): string | null => {
  const need = NEEDS[scenario.net]

  return need !== undefined && counts[need[0]] === 0 ? need[1] : null
}

// The baseline keeps what the page shows with real data, read with its measurement: the empty and error runs are
// compared with it.
const measure = async (session: Session, plan: Plan, context: Context) => {
  const options: ProbeOptions = { checks: context.scenario.checks, ignore: plan.ignore, touch: context.viewport.width < TOUCH_WIDTH, baseline: context.baseline, snapshot: context.scenario.name === 'baseline' }
  const result = await session.page.evaluate(`globalThis.__chaos.measure(${JSON.stringify(options)})`)

  if (!isProbeResult(result)) throw new Error('the probe returned no result')


  await enrichCauses(session.cdp, result.groups, { sheets: session.sheets, cache: session.rules, scope: `${context.place}|${context.scenario.net}` })

  return { groups: result.groups, snapshot: isSnapshot(result.snapshot) ? result.snapshot : null, capped: result.capped === true }
}

const shoot = async (session: Session, plan: Plan, context: Context, overlay: { labels: Record<string, string>; options: DrawOptions }) => {
  const file = join(plan.out, `${fileStem(context.name)}.png`)

  await session.page.evaluate(`globalThis.__chaos.draw(${JSON.stringify(overlay.labels)}, ${JSON.stringify(`nelcota-chaos · ${context.name}`)}, ${JSON.stringify(overlay.options)})`)
  await session.page.screenshot(file, MAX_SHOT_SCREENS * context.viewport.height)
  await session.page.evaluate('globalThis.__chaos.clear()')

  return displayPath(file)
}

// The baseline and the network scenarios load cold, as a first visit, so layout shift and failed images are real.
const isCold = (scenario: Scenario) => scenario.name === 'baseline' || scenario.net !== 'none'

const load = async (session: Session, plan: Plan, context: Context) => {
  await session.page.setViewport(context.viewport.width, context.viewport.height)
  await session.network.setMode(context.scenario.net)
  await session.page.setCold(isCold(context.scenario))
  session.runtime.reset()
  await (context.scenario.action === 'jumps' ? watchedLoad(session, context.url) : session.page.navigate(context.url))

  for (const step of plan.steps) await session.page.act(step)

  if (plan.steps.length > 0) await session.page.idle()

  if (context.scenario.wait > 0) await sleep(context.scenario.wait)

  await session.ensureProbe()
}

const result = (context: Context, fields: Partial<RunResult>): RunResult => ({
  name: context.name,
  vp: `${String(context.viewport.width)}x${String(context.viewport.height)}`,
  scenario: context.scenario.name,
  place: context.place,
  groups: [],
  shot: null,
  capped: false,
  error: null,
  skipped: null,
  snapshot: null,
  ...fields,
})

const lacksBaseline = (context: Context) => context.baseline === null && (context.scenario.checks.includes('empty') || context.scenario.checks.includes('error'))

// On the page the previous run left clean: only the per-run state is reset.
const reuse = async (session: Session) => {
  await session.network.setMode('none')
  session.runtime.reset()
  await session.ensureProbe()
}

// Loads the page, or reuses it when it is clean and the scenario leaves the network alone.
const open = async (session: Session, plan: Plan, context: Context, place: PlaceState) => {
  const isReused = place.isClean && canReusePage(context.scenario)

  place.isClean = false

  if (isReused) return reuse(session)


  await load(session, plan, context)
  place.loadEntries = session.runtime.entries()
}

// The baseline changes nothing; an undoable scenario is clean once undoAll() has put the page back.
const leavesClean = async (session: Session, scenario: Scenario) => {
  if (scenario.name === 'baseline') return true

  if (!isUndoable(scenario)) return false


  return (await session.page.evaluate('globalThis.__chaos.undo()')) === true
}

type ShotMarks = { labels: Record<string, string>; reopen: number | null; options: DrawOptions }

const shootRun = async (session: Session, plan: Plan, context: Context, marks: ShotMarks) => {
  if (marks.reopen !== null) await reopenPopup(session, marks.reopen)

  return shoot(session, plan, context, { labels: marks.labels, options: marks.options })
}

const extraMarksOf = (groups: readonly RawGroup[]): ExtraMark[] =>
  groups.map((group) => ({ key: group.key, sev: group.sev, selector: group.cause.el }))

const measureRun = async (session: Session, plan: Plan, context: Context, runtime: { registry: Registry; loadEntries: readonly RuntimeEntry[] }): Promise<RunResult> => {
  const prepared = await prepare(session, plan, context.scenario, context.url)
  const skipped = prepared.skipped ?? skipReason(context.scenario, session.network.counts())

  if (skipped !== null) return result(context, { skipped })


  const measured = await measure(session, plan, context)
  // A press in "jumps" gets the guard's empty answer, and the errors that causes are the audit's own.
  const entries = context.scenario.action === 'jumps' ? [] : [...runtime.loadEntries, ...session.runtime.entries()]
  const groups: RawGroup[] = [...measured.groups, ...prepared.extra, ...runtimeGroups(entries, FAILING.has(context.scenario.net))]
  const labels = runtime.registry.assign(groups)
  const options: DrawOptions = { counts: sumOf(groups), extra: extraMarksOf(prepared.extra) }
  const shot = plan.shots && (groups.length > 0 || plan.shotRuns.includes(context.name)) ? await shootRun(session, plan, context, { labels, reopen: prepared.reopen, options }) : null

  return result(context, { groups, shot, capped: measured.capped, snapshot: measured.snapshot })
}

const runOne = async (session: Session, plan: Plan, context: Context, state: { registry: Registry; place: PlaceState }): Promise<RunResult> => {
  if (lacksBaseline(context)) return result(context, { skipped: 'the baseline run failed, so there is nothing to compare with' })


  const isReused = state.place.isClean && canReusePage(context.scenario)

  await open(session, plan, context, state.place)

  // Only the baseline must show something: a blank page under a failing network is a finding of its own.
  if (context.scenario.name === 'baseline' && (await session.page.evaluate(SHOWS_NOTHING)) === true) throw new Error(`nothing to measure, ${BLANK_HINT}`)


  const run = await measureRun(session, plan, context, { registry: state.registry, loadEntries: isReused ? state.place.loadEntries : [] })

  state.place.isClean = await leavesClean(session, context.scenario)

  return run
}

const routeUrl = (base: string, route: string) => (route === '' ? base : new URL(route, base).href)

const runName = (scenario: string, viewport: Viewport, route: string, isMultiRoute: boolean) => `${scenario}@${viewportName(viewport)}${isMultiRoute ? ` ${route}` : ''}`

const progress = (run: RunResult) => {
  const state = run.error ?? run.skipped ?? `${String(run.groups.length)} group${run.groups.length === 1 ? '' : 's'}`

  process.stderr.write(`chaos: ${run.name}: ${state}\n`)
}

// The page as it opens says what no scenario reads.
const withNotes = async (session: Session, run: RunResult): Promise<RunResult> =>
  run.snapshot === null ? run : { ...run, notes: frameNotes(await session.page.evaluate(SHOWN_FRAMES).catch(() => 0)) }

// A page that opens and then never finishes under a slow network still has its other scenarios to run.
const endsPlace = (run: RunResult, baseline: Snapshot | null) => isDead(run.error ?? '') || (baseline === null && isHopeless(run.error ?? ''))

// Runs in execution order, results in catalog order: the report reads the same whatever order they ran in.
const runPlace = async (session: Session, plan: Plan, place: { route: string; viewport: Viewport }, registry: Registry) => {
  const results = new Map<string, RunResult>()
  const state: { registry: Registry; place: PlaceState } = { registry, place: { isClean: false, loadEntries: [] } }
  let baseline: Snapshot | null = null

  for (const name of executionOrder(plan.scenarios)) {
    const scenario = scenarioOf(name)
    const context: Context = { ...place, scenario, baseline, url: routeUrl(session.target, place.route), name: runName(name, place.viewport, place.route, plan.routes.length > 1), place: `${place.route}@${viewportName(place.viewport)}` }
    const run = await runOne(session, plan, context, state).catch((error: unknown) => result(context, { error: firstLine(error) }))

    results.set(name, baseline === null ? await withNotes(session, run) : run)
    baseline ??= run.snapshot
    progress(run)

    if (endsPlace(run, baseline)) break
  }

  return plan.scenarios.flatMap((name) => results.get(name) ?? [])
}

// A page that stopped answering at one size will not answer at the next.
const runRoute = async (session: Session, plan: Plan, route: string, registry: Registry) => {
  const results: RunResult[] = []

  for (const viewport of plan.viewports) {
    const runs = await runPlace(session, plan, { route, viewport }, registry)

    results.push(...runs)

    if (runs.some((run) => isDead(run.error ?? '')) || runs.every((run) => isHopeless(run.error ?? ''))) break
  }

  return results
}

export const runAudit = async (plan: Plan): Promise<Result<Report>> => {
  mkdirSync(plan.out, { recursive: true })

  const session = await openSession(plan).catch((error: unknown) => fail<Session>(firstLine(error)))

  if (!session.ok) return fail(session.error)


  const registry = createRegistry()
  const results: RunResult[] = []

  try {
    for (const route of plan.routes) {
      results.push(...(await runRoute(session.value, plan, route, registry)))
    }
  } finally {
    await session.value.close()
  }

  const shownTarget = plan.local === null ? (plan.target ?? session.value.target) : displayPath(plan.local)

  return ok(buildReport(results, registry.ids, recordOf(plan, shownTarget), shownTarget))
}
