// The report: groups merged across runs, sorted by severity, compact enough for an agent to read whole.

import { SEVERITY_RANK } from '../probe/group.ts'
import type { RawGroup, Severity, Snapshot } from '../probe/types.ts'
import type { FailOn } from './args.ts'
import type { PlanRecord } from './plan.ts'
import { isRecord } from '../kit/result.ts'

export type Sum = { critical: number; major: number; warning: number }

export type Group = RawGroup & { id: string; runs: string[]; more?: number; new?: true }

export type RunReport = { run: string; vp: string; sum: Sum; groups?: string[]; shot?: string; capped?: true; notes?: string[]; error?: string; skipped?: string }

export type Report = {
  v: 1
  tool: 'nelcota-chaos'
  target: string
  seed: number
  plan: PlanRecord
  sum: Sum & { groups: number; runs: number; errors: number; skipped: number }
  groups: Group[]
  runs: RunReport[]
}

// What one run produced, before merging.
export type RunResult = {
  name: string
  vp: string
  scenario: string
  place: string
  groups: RawGroup[]
  shot: string | null
  capped: boolean
  // What the page holds and the run did not read.
  notes?: string[]
  error: string | null
  skipped: string | null
  snapshot: Snapshot | null
}

const MAX_RUNS = 6

export const emptySum = (): Sum => ({ critical: 0, major: 0, warning: 0 })

export const sumOf = (groups: readonly { sev: Severity }[]) =>
  groups.reduce((sum, group) => ({ ...sum, [group.sev]: sum[group.sev] + 1 }), emptySum())

const sevText = (sum: Sum) => `critical ${String(sum.critical)} · major ${String(sum.major)} · warning ${String(sum.warning)}`

const isWorseOrEqual = (sev: Severity, level: FailOn) => level !== 'none' && SEVERITY_RANK[sev] <= SEVERITY_RANK[level]

export const exitCodeOf = (report: Report, failOn: FailOn) => {
  if (report.sum.errors > 0) return 3


  return report.groups.some((group) => isWorseOrEqual(group.sev, failOn)) ? 1 : 0
}

// Empty fields are left out: every token counts when an agent reads the report.
export const toJson = (report: Report) => JSON.stringify(report)

const runsText = (group: Group) => `${group.runs.join(', ')}${group.more === undefined ? '' : ` (+${String(group.more)})`}`

const causeText = (group: Group) => {
  const { cause } = group
  const detail = cause.prop === undefined ? '' : ` (${cause.prop}${cause.is === undefined ? '' : `: ${cause.is}`})`

  return `${cause.kind} at ${cause.el}${detail}`
}

const groupText = (group: Group) =>
  [
    `${group.id} ${group.sev} ${group.kinds.join(', ')}${group.new === true ? ' · new under chaos' : ''} · ${String(group.n)} element${group.n === 1 ? '' : 's'}${group.note === undefined ? '' : ` · ${group.note}`}`,
    `   cause: ${causeText(group)}`,
    ...(group.cause.at === undefined ? [] : [`   css: ${group.cause.css ?? '(not set)'} in ${group.cause.rule ?? '?'} at ${group.cause.at}`]),
    ...(group.cause.src === undefined ? [] : [`   source: ${group.cause.src}`]),
    `   fix: ${group.cause.fix}`,
    `   runs: ${runsText(group)}`,
  ].join('\n')

const runLine = (run: RunReport) => {
  if (run.error !== undefined) return `${run.run}: ERROR ${run.error}`

  if (run.skipped !== undefined) return `${run.run}: skipped (${run.skipped})`


  const capped = run.capped === true ? ' (capped at 8000 elements)' : ''

  return `${run.run}: ${sevText(run.sum)}${run.shot === undefined ? '' : ` · ${run.shot}`}${capped}${(run.notes ?? []).map((note) => ` · ${note}`).join('')}`
}

const isQuiet = (run: RunReport) => run.error === undefined && run.skipped === undefined && run.groups === undefined && run.capped !== true && run.notes === undefined

const quietLine = (count: number) => (count === 0 ? [] : [`${String(count)} more run${count === 1 ? '' : 's'} found nothing`])

export const toText = (report: Report) =>
  [
    `nelcota-chaos · ${report.target} · ${String(report.sum.runs)} runs · ${sevText(report.sum)} · ${String(report.sum.groups)} groups · errors ${String(report.sum.errors)}`,
    '',
    ...report.groups.map(groupText),
    '',
    ...report.runs.filter((run) => !isQuiet(run)).map(runLine),
    ...quietLine(report.runs.filter(isQuiet).length),
  ].join('\n')

export const capRuns = (runs: readonly string[]) => (runs.length > MAX_RUNS ? { runs: runs.slice(0, MAX_RUNS), more: runs.length - MAX_RUNS } : { runs: [...runs] })

const isCount = (value: unknown) => typeof value === 'number' && Number.isFinite(value)

const isSum = (value: unknown): value is Sum => isRecord(value) && isCount(value['critical']) && isCount(value['major']) && isCount(value['warning'])

const isRunReport = (value: unknown): value is RunReport => isRecord(value) && typeof value['run'] === 'string' && isSum(value['sum']) && (value['groups'] === undefined || isStrings(value['groups']))

const isGroupEntry = (value: unknown) => isRecord(value) && typeof value['id'] === 'string' && typeof value['key'] === 'string' && typeof value['sev'] === 'string' && isStrings(value['runs']) && isStrings(value['kinds']) && isRecord(value['cause'])

const isStrings = (value: unknown) => Array.isArray(value) && value.every((item) => typeof item === 'string')

// --against repeats the plan: its lists and seed are read as they are.
const isPlanRecord = (value: unknown) =>
  isRecord(value) && (value['interactions'] === undefined || typeof value['interactions'] === 'string') && isStrings(value['routes']) && isStrings(value['viewports']) && isStrings(value['scenarios']) && isStrings(value['ignore']) && isCount(value['seed'])

// Deep enough for compare: totals, every run's totals and every group's key and severity are read from it.
const hasReportParts = (value: Record<string, unknown>) =>
  isSum(value['sum']) && Array.isArray(value['runs']) && value['runs'].every(isRunReport) && Array.isArray(value['groups']) && value['groups'].every(isGroupEntry)

export const isReport = (value: unknown): value is Report => isRecord(value) && value['v'] === 1 && value['tool'] === 'nelcota-chaos' && isPlanRecord(value['plan']) && hasReportParts(value)
