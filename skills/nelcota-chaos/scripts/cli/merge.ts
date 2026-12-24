// Runs in, report out: the same root cause found in six runs is one group that lists the six runs. A group is
// "new" when chaos made it: the baseline of that page and viewport did not have it.

import { SEVERITY_RANK, worse } from '../probe/group.ts'
import type { RawGroup } from '../probe/types.ts'
import type { PlanRecord } from './plan.ts'
import { capRuns, emptySum, sumOf, type Group, type Report, type RunReport, type RunResult } from './report.ts'

type Merged = { raw: RawGroup; runs: string[]; isNew: boolean }

// A baseline that failed or was skipped measured nothing: its place has no baseline, not an empty one.
const isMeasuredBaseline = (result: RunResult) => result.scenario === 'baseline' && result.error === null && result.skipped === null

const baselineKeys = (results: readonly RunResult[]) => {
  const keys = new Map<string, Set<string>>()

  for (const result of results.filter(isMeasuredBaseline)) keys.set(result.place, new Set(result.groups.map((group) => group.key)))

  return keys
}

// Without a baseline for its place, nothing says chaos made the group: it is not marked new.
const isNewUnderChaos = (baselines: ReadonlyMap<string, ReadonlySet<string>>, result: RunResult, key: string) => {
  // What moves in "jumps" moves with the demo data too: no chaos made it.
  if (result.scenario === 'baseline' || result.scenario === 'jumps') return false


  const known = baselines.get(result.place)

  return known !== undefined && !known.has(key)
}

const absorb = (merged: Merged, group: RawGroup, run: string, isNew: boolean) => {
  merged.runs.push(run)
  merged.isNew ||= isNew
  merged.raw = {
    ...merged.raw,
    sev: worse(merged.raw.sev, group.sev),
    kinds: [...new Set([...merged.raw.kinds, ...group.kinds])],
    n: Math.max(merged.raw.n, group.n),
    ...(group.metric === undefined ? {} : { metric: Math.max(merged.raw.metric ?? group.metric, group.metric) }),
  }
}

const mergeGroups = (results: readonly RunResult[]) => {
  const baselines = baselineKeys(results)
  const merged = new Map<string, Merged>()

  for (const result of results) {
    for (const group of result.groups) {
      const isNew = isNewUnderChaos(baselines, result, group.key)
      const known = merged.get(group.key)

      if (known === undefined) merged.set(group.key, { raw: group, runs: [result.name], isNew })

      if (known !== undefined) absorb(known, group, result.name, isNew)
    }
  }

  return [...merged.values()]
}

// Worst first, then the groups that break the most elements in the most runs.
const byPriority = (a: Group, b: Group) => {
  const bySeverity = SEVERITY_RANK[a.sev] - SEVERITY_RANK[b.sev]

  return bySeverity === 0 ? b.runs.length * b.n - a.runs.length * a.n : bySeverity
}

const toGroup = (merged: Merged, ids: ReadonlyMap<string, string>): Group => ({
  id: ids.get(merged.raw.key) ?? '?',
  ...merged.raw,
  ...capRuns(merged.runs),
  ...(merged.isNew ? { new: true as const } : {}),
})

const toRunReport = (result: RunResult, ids: ReadonlyMap<string, string>): RunReport => ({
  run: result.name,
  vp: result.vp,
  sum: sumOf(result.groups),
  ...(result.groups.length === 0 ? {} : { groups: result.groups.map((group) => ids.get(group.key) ?? '?') }),
  ...(result.shot === null ? {} : { shot: result.shot }),
  ...(result.capped ? { capped: true as const } : {}),
  ...(result.notes === undefined || result.notes.length === 0 ? {} : { notes: result.notes }),
  ...(result.error === null ? {} : { error: result.error }),
  ...(result.skipped === null ? {} : { skipped: result.skipped }),
})

export const buildReport = (results: readonly RunResult[], ids: ReadonlyMap<string, string>, plan: PlanRecord, target: string): Report => {
  const groups = mergeGroups(results)
    .map((merged) => toGroup(merged, ids))
    .sort(byPriority)

  return {
    v: 1,
    tool: 'nelcota-chaos',
    target,
    seed: plan.seed,
    plan,
    sum: {
      ...(groups.length === 0 ? emptySum() : sumOf(groups)),
      groups: groups.length,
      runs: results.length,
      errors: results.filter((result) => result.error !== null).length,
      skipped: results.filter((result) => result.skipped !== null).length,
    },
    groups,
    runs: results.map((result) => toRunReport(result, ids)),
  }
}

// Ids in order of discovery, so the tag drawn in a run's screenshot matches the report.
export const createRegistry = () => {
  const ids = new Map<string, string>()

  return {
    ids,
    assign: (groups: readonly RawGroup[]) => {
      for (const group of groups) {
        if (!ids.has(group.key)) ids.set(group.key, `G${String(ids.size + 1)}`)
      }

      return Object.fromEntries(groups.map((group) => [group.key, ids.get(group.key) ?? '?']))
    },
  }
}
