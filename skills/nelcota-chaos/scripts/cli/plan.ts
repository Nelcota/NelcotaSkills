// Flags, config and an earlier report (--against) resolved into one plan. Flags win; then the earlier report, so a
// re-audit repeats its target, routes, viewports, scenarios, seed and ignore list exactly, whatever the config says
// now; the config fills in the rest (steps, clicks, overlays, failOn) and everything on a first audit.

import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import type { FailOn, Flags } from './args.ts'
import type { Config } from './config.ts'
import type { Step } from './page.ts'
import { allOk, fail, ok, type Result } from '../kit/result.ts'
import { expandScenarios } from './scenarios.ts'

export type Viewport = { width: number; height: number }

export type Plan = {
  target: string | null
  local: string | null
  routes: string[]
  viewports: Viewport[]
  scenarios: string[]
  seed: number
  cdp: string | null
  tab: string | null
  browser: string | null
  out: string
  shots: boolean
  shotRuns: string[]
  failOn: FailOn
  format: 'json' | 'text'
  ignore: string[]
  steps: Step[]
  overlays: string[]
  clicks: string[]
  allowWrites: boolean
  against: string | null
}

// What a report keeps of its plan, so --against can run the same audit again.
export type PlanRecord = { interactions?: string; target: string | null; routes: string[]; viewports: string[]; scenarios: string[]; seed: number; ignore: string[] }

export type Previous = { plan: PlanRecord; shotRuns: string[]; dir?: string }

const DEFAULT_VIEWPORTS = ['1280', '768', '375', '320']
const DEFAULT_SEED = 1

const HEIGHTS: [number, number][] = [
  [1024, 800],
  [600, 1024],
  [0, 740],
]

const heightFor = (width: number) => HEIGHTS.find(([min]) => width >= min)?.[1] ?? 740

// A side under 200px is no real screen; past 4096px the screenshots grow too big to read or even capture.
const MIN_SIDE = 200
const MAX_SIDE = 4096

const isSide = (value: number) => Number.isInteger(value) && value >= MIN_SIDE && value <= MAX_SIDE

export const parseViewport = (value: string): Result<Viewport> => {
  const match = /^(\d+)(?:\s*[x×]\s*(\d+))?$/.exec(value.trim())
  const width = Number(match?.[1])
  const height = match?.[2] === undefined ? heightFor(width) : Number(match[2])

  if (match === null || !isSide(width) || !isSide(height)) return fail(`viewport "${value}" must be a width, or WxH, each from ${String(MIN_SIDE)} to ${String(MAX_SIDE)}`)


  return ok({ width, height })
}

export const viewportName = (viewport: Viewport) => (viewport.height === heightFor(viewport.width) ? String(viewport.width) : `${String(viewport.width)}x${String(viewport.height)}`)

const isUrl = (value: string) => /^https?:\/\//i.test(value)

// A URL stays a URL; a file:// URL or a path that exists is served locally.
const resolveLocal = (value: string, bases: readonly string[]) => {
  if (value.startsWith('file:')) {
    const path = fileURLToPath(value)

    return existsSync(path) ? path : null
  }

  for (const base of bases) {
    const path = resolve(base, value)

    if (existsSync(path)) return path
  }

  return null
}

const resolveTarget = (value: string | null, bases: readonly string[]): Result<{ target: string | null; local: string | null }> => {
  if (value === null) return ok({ target: null, local: null })

  if (isUrl(value)) return ok({ target: value, local: null })


  const local = resolveLocal(value, bases)

  return local === null ? fail(`"${value}" is neither a URL nor an existing file`) : ok({ target: null, local })
}

const firstOf = <T>(...lists: readonly (readonly T[] | undefined)[]): T[] => [...(lists.find((list) => list !== undefined && list.length > 0) ?? [])]

const targetValue = (positional: readonly string[], config: Config, previous: Previous | null) => {
  if (positional[0] !== undefined) return { value: positional[0], bases: [process.cwd()] }

  if (previous !== null && previous.plan.target !== null) return { value: previous.plan.target, bases: previous.dir === undefined ? [process.cwd()] : [process.cwd(), previous.dir] }


  return { value: config.url, bases: [config.dir] }
}

type Sources = { flags: Flags; config: Config; previous: Previous | null }

// The earlier report's list already holds the config's and the flags' of that audit; flags given now are added.
const ignoreOf = ({ flags, config, previous }: Sources) => [...new Set([...(previous?.plan.ignore ?? config.ignore), ...flags.ignore])]

const seedOf = ({ flags, config, previous }: Sources) => flags.seed ?? previous?.plan.seed ?? config.seed ?? DEFAULT_SEED

// The settings that the flags, the config and an earlier report can each give.
const layered = (sources: Sources) => {
  const { flags, config, previous } = sources

  return {
    routes: firstOf(flags.routes, previous?.plan.routes, config.routes, ['']),
    seed: seedOf(sources),
    shotRuns: previous?.shotRuns ?? [],
    failOn: flags.failOn ?? config.failOn ?? 'none',
    ignore: ignoreOf(sources),
    steps: config.steps,
    overlays: config.overlays,
    clicks: config.clicks,
  }
}

const fromFlags = (flags: Flags) => ({
  cdp: flags.cdp,
  tab: flags.tab,
  browser: flags.browser,
  out: resolve(flags.out),
  shots: flags.shots,
  format: flags.format,
  allowWrites: flags.allowWrites,
  against: flags.against,
})

const hasTarget = (target: { target: string | null; local: string | null }, flags: Flags) => target.target !== null || target.local !== null || flags.cdp !== null

// Windows paths differ in case only: C:\Out and c:\out are one folder.
const samePath = (a: string, b: string) => (process.platform === 'win32' ? resolve(a).toLowerCase() === resolve(b).toLowerCase() : resolve(a) === resolve(b))

// A route is a path on the audited site; a full URL or a protocol-relative one would audit another site.
const isPath = (route: string) => !/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(route.trim())

// The audit writes its report and screenshots into --out: the same folder as --against would overwrite the report
// and screenshots the comparison reads.
const conflictOf = ({ flags, previous, config }: Sources, routes: readonly string[]) => {
  if (flags.against !== null && samePath(flags.against, flags.out)) return `--against and --out are the same folder (${resolve(flags.out)}): write the re-audit to another one, such as --out .chaos/after`

  const foreign = routes.find((route) => !isPath(route))


  return foreign === undefined ? interactionConflict(previous, config) : `route "${foreign}" is not a path on the audited site: give paths such as /billing`
}

// Compare a description only. A report must never supply actions to execute in a signed-in browser.
const interactionsOf = ({ steps, clicks, overlays }: Pick<Plan, 'steps' | 'clicks' | 'overlays'>) => JSON.stringify({ steps, clicks, overlays })

const interactionConflict = (previous: Previous | null, config: Config) => {
  const recorded = previous?.plan.interactions

  return recorded !== undefined && recorded !== interactionsOf(config) ? 'steps, clicks or overlays differ from the baseline. Supply the same --config or start a new baseline.' : null
}

export const resolvePlan = (positional: readonly string[], flags: Flags, config: Config, previous: Previous | null): Result<Plan> => {
  const wanted = targetValue(positional, config, previous)
  const target = resolveTarget(wanted.value, wanted.bases)
  const viewports = allOk(firstOf(flags.viewports, previous?.plan.viewports, config.viewports, DEFAULT_VIEWPORTS).map(parseViewport))
  const scenarios = expandScenarios(firstOf(flags.scenarios, previous?.plan.scenarios, config.scenarios), config.clicks.length > 0)
  const settings = layered({ flags, config, previous })
  const conflict = conflictOf({ flags, config, previous }, settings.routes)

  if (conflict !== null) return fail(conflict)

  if (!target.ok) return fail(target.error)

  if (!viewports.ok) return fail(viewports.error)

  if (!scenarios.ok) return fail(scenarios.error)

  if (!hasTarget(target.value, flags)) return fail('give a URL or a file to audit, set "url" in .chaosrc.json, or use --cdp with --tab')


  return ok({ ...target.value, ...settings, ...fromFlags(flags), viewports: viewports.value, scenarios: scenarios.value })
}

export const recordOf = (plan: Plan, target: string): PlanRecord => ({
  target,
  interactions: interactionsOf(plan),
  routes: plan.routes,
  viewports: plan.viewports.map(viewportName),
  scenarios: plan.scenarios,
  seed: plan.seed,
  ignore: plan.ignore,
})
