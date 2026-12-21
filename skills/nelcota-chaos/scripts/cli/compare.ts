// Before and after: the severity diff per run and the groups the fix created or made worse (regressions). The
// side-by-side screenshots are in composite.ts.

import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { SEVERITY_RANK } from '../probe/group.ts'
import type { Severity } from '../probe/types.ts'
import { emptySum, isReport, type Group, type Report, type RunReport, type Sum } from './report.ts'
import { fail, ok, type Result } from '../kit/result.ts'

export type Diff = { run: string; before: Sum | null; after: Sum; beforeShot: string | null; afterShot: string | null; error: string | null; skipped: string | null }

// was: the severity the group had before, when it was already there and got worse.
export type Regression = Group & { was?: Severity }

// unchecked: earlier groups whose runs were skipped or failed this time, so nothing says whether they are fixed.
export type Comparison = { total: { before: Sum; after: Sum }; runs: Diff[]; added: Regression[]; fixed: number; unchecked: number }

// A truncated or hand-edited report is not a report: the caller answers with a usage error, not a crash.
const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

export const readReport = (dir: string): Result<Report> => {
  const file = join(dir, 'report.json')

  if (!existsSync(file)) return fail(`no report.json in ${dir}: run "audit --out ${dir}" first`)


  const raw = parseJson(readFileSync(file, 'utf8'))

  return isReport(raw) ? ok(raw) : fail(`${file} is not a nelcota-chaos report`)
}

const totalOf = (report: Report): Sum => ({ critical: report.sum.critical, major: report.sum.major, warning: report.sum.warning })

// A critical or major group the earlier report did not have, or had at a lower severity. New warnings are listed in
// the report, not failed.
const regressionOf = (group: Group, earlier: ReadonlyMap<string, Group>): Regression | null => {
  if (group.sev === 'warning') return null


  const known = earlier.get(group.key)

  if (known === undefined) return group

  return SEVERITY_RANK[group.sev] < SEVERITY_RANK[known.sev] ? { ...group, was: known.sev } : null
}

const isMeasured = (run: RunReport) => run.error === undefined && run.skipped === undefined

// Group.runs is capped for display. The reverse index on each run keeps every group ID.
const uncheckedIds = (before: Report, measured: ReadonlySet<string>) =>
  new Set(before.runs.filter((run) => !measured.has(run.run)).flatMap((run) => run.groups ?? []))

const diffOf = (run: RunReport, previous: RunReport | undefined): Diff => ({
  run: run.run,
  before: previous?.sum ?? null,
  after: run.sum,
  beforeShot: previous?.shot ?? null,
  afterShot: run.shot ?? null,
  error: run.error ?? null,
  skipped: run.skipped ?? null,
})

// Even a clean baseline cannot be verified by dropping its viewport from the next run.
const missingRuns = (before: Report, after: Report): Diff[] => {
  const present = new Set(after.runs.map((run) => run.run))

  return before.runs.filter((run) => !present.has(run.run)).map((run) => ({
    run: run.run, before: run.sum, after: emptySum(), beforeShot: null, afterShot: null, error: 'not in the after report', skipped: null,
  }))
}

export const compareReports = (before: Report, after: Report): Comparison => {
  const earlier = new Map(before.groups.map((group) => [group.key, group]))
  const kept = new Set(after.groups.map((group) => group.key))
  const earlierRuns = new Map(before.runs.map((run) => [run.run, run]))
  const measured = new Set(after.runs.filter(isMeasured).map((run) => run.run))
  const gone = before.groups.filter((group) => !kept.has(group.key))
  const unchecked = uncheckedIds(before, measured)
  const unresolved = gone.filter((group) => unchecked.has(group.id) || !group.runs.every((run) => measured.has(run))).length

  return {
    total: { before: totalOf(before), after: totalOf(after) },
    runs: [...after.runs.map((run) => diffOf(run, earlierRuns.get(run.run))), ...missingRuns(before, after)],
    added: after.groups.flatMap((group) => regressionOf(group, earlier) ?? []),
    fixed: gone.length - unresolved,
    unchecked: unresolved,
  }
}

const arrow = (before: Sum | null, after: Sum) => {
  const from = before ?? emptySum()

  return `critical ${String(from.critical)} → ${String(after.critical)} · major ${String(from.major)} → ${String(after.major)} · warning ${String(from.warning)} → ${String(after.warning)}`
}

const sevText = (sum: Sum) => `critical ${String(sum.critical)} · major ${String(sum.major)} · warning ${String(sum.warning)}`

const countOf = (sum: Sum | null) => (sum === null ? 0 : sum.critical + sum.major + sum.warning)

// A run with nothing before and nothing after says nothing: only the runs that changed or still fail are listed.
export const isClean = (diff: Diff) => countOf(diff.before) === 0 && countOf(diff.after) === 0

const plural = (count: number, word: string) => `${String(count)} ${word}${count === 1 ? '' : 's'}`

const totalLine = (comparison: Comparison) => {
  const unchecked = comparison.unchecked === 0 ? '' : ` · ${plural(comparison.unchecked, 'group')} not checked again (their runs were skipped or failed)`

  return `${comparison.unchecked > 0 ? 'INCOMPLETE · ' : ''}total: ${arrow(comparison.total.before, comparison.total.after)} · ${plural(comparison.fixed, 'group')} fixed${unchecked}`
}

const runLine = (diff: Diff) => {
  if (diff.error !== null) return `${diff.run}: ERROR ${diff.error}`

  if (diff.skipped !== null) return `${diff.run}: skipped (${diff.skipped}), not compared; it had ${sevText(diff.before ?? emptySum())} before`


  return `${diff.run}: ${arrow(diff.before, diff.after)}`
}

const regressionLine = (group: Regression) =>
  `REGRESSION ${group.id} ${group.sev}${group.was === undefined ? '' : ` (was ${group.was})`} ${group.kinds.join(', ')} · ${group.cause.kind} at ${group.cause.el} · ${group.runs.join(', ')}`

export const comparisonText = (comparison: Comparison) =>
  [totalLine(comparison), ...comparison.runs.filter((diff) => diff.error !== null || !isClean(diff)).map(runLine), ...comparison.added.map(regressionLine)].join('\n')

export const exitCodeOfComparison = (comparison: Comparison) => {
  if (comparison.unchecked > 0 || comparison.runs.some((diff) => diff.error !== null)) return 3


  return comparison.added.length > 0 ? 1 : 0
}
