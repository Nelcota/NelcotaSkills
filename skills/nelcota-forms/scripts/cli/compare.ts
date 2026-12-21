// Before and after, run by run: how many issues and warnings went, and any finding the fix created.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { fail, ok, type Result } from '../kit/result.ts'
import type { Finding } from './findings.ts'
import { isReport, type Report, type RunReport } from './report.ts'

export type Diff = { run: string; before: RunReport | null; after: RunReport | null; added: Finding[] }

export const readReport = (dir: string): Result<Report> => {
  try {
    const parsed: unknown = JSON.parse(readFileSync(join(dir, 'report.json'), 'utf8'))

    return isReport(parsed) ? ok(parsed) : fail(`${dir}/report.json is not a nelcota-forms report`)
  } catch {
    return fail(`cannot read ${dir}/report.json`)
  }
}

// A finding is the same rule on the same elements: its cause quotes values (what a mask kept, a request's path) that
// a partial fix may change, and that must not read as a new finding.
const findingKey = (finding: Finding) => `${finding.rule}|${[...finding.els].sort().join(',')}`

export const diffReports = (before: Report, after: Report): Diff[] => {
  if (before.asked?.scope !== after.asked?.scope || before.asked?.submit !== after.asked?.submit) return [{ run: 'plan', before: null, after: null, added: [] }]


  const names = [...new Set([...before.runs, ...after.runs].map((run) => run.run))]

  return names.map((run) => {
    const old = before.runs.find((entry) => entry.run === run) ?? null
    const now = after.runs.find((entry) => entry.run === run) ?? null
    const known = new Set((old?.findings ?? []).map(findingKey))

    return { run, before: old, after: now, added: (now?.findings ?? []).filter((finding) => !known.has(findingKey(finding))) }
  })
}

const countOf = (run: RunReport | null, sev: 'issue' | 'warn') => (run === null ? '-' : String(run.sum[sev]))

const mismatch = (diff: Diff) => {
  if (diff.before === null && diff.after === null) return 'different or unknown --scope or --no-submit settings. Repeat both audits with the same options.'

  if (diff.before === null) return 'not in the before report'

  if (diff.after === null) return 'not in the after report'

  return diff.before.vp === diff.after.vp ? null : 'viewport dimensions changed'
}

const diffLines = (diff: Diff) => {
  const reason = mismatch(diff)

  if (reason !== null) return [`${diff.run}: error: ${reason}`]


  const head = `${diff.run}: issue ${countOf(diff.before, 'issue')} → ${countOf(diff.after, 'issue')} · warn ${countOf(diff.before, 'warn')} → ${countOf(diff.after, 'warn')}`
  const errors = [diff.before, diff.after].flatMap((run) => (run?.error === undefined ? [] : [`  error: ${run.error}`]))

  return [head, ...errors, ...diff.added.map((finding) => `  new ${finding.sev} ${finding.rule}: ${finding.els.join(', ')}`)]
}

export const diffText = (diffs: Diff[]) => diffs.flatMap(diffLines).join('\n')

export const hasFailedRun = (diffs: Diff[]) => diffs.some((diff) => mismatch(diff) !== null || diff.before?.error !== undefined || diff.after?.error !== undefined)

export const hasRegression = (diffs: Diff[]) => diffs.some((diff) => diff.added.length > 0)
