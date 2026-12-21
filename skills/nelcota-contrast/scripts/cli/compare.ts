// Before and after, run by run: how many issues and warnings went, and any finding the fix created.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { fail, ok, type Result } from '../kit/result.ts'
import type { Finding } from './findings.ts'
import { isReport, type Asked, type Report, type RunReport } from './report.ts'

// gap: why this run cannot be compared; null when both sides measured it.
export type Diff = { run: string; before: RunReport | null; after: RunReport | null; added: Finding[]; gap: string | null }

export const readReport = (dir: string): Result<Report> => {
  try {
    const parsed: unknown = JSON.parse(readFileSync(join(dir, 'report.json'), 'utf8'))

    return isReport(parsed) ? ok(parsed) : fail(`${dir}/report.json is not a nelcota-contrast report this version can read: audit again`)
  } catch {
    return fail(`cannot read ${dir}/report.json`)
  }
}

// The line of a rule and how many more rules read its token move with any edit: neither makes a finding new.
const MOVING = /(?::\d+)?(?:, and \d+ more rules? reading it)?$/

// toJson leaves out an empty cause, so one read from disk is undefined.
const findingKey = (finding: Finding) => `${finding.rule}|${finding.cause?.replace(MOVING, '') ?? finding.els.join(',')}`

// New: not there before, or only a warning before.
const addedTo = (before: Finding[], after: Finding[]) => {
  const known = new Set(before.map(findingKey))
  const issues = new Set(before.filter((finding) => finding.sev === 'issue').map(findingKey))

  return after.filter((finding) => !known.has(findingKey(finding)) || (finding.sev === 'issue' && !issues.has(findingKey(finding))))
}

const gapOf = (before: RunReport | null, after: RunReport | null) => {
  if (before === null) return 'not in the before report'


  return after === null ? 'not in the after report' : null
}

export const diffReports = (before: Report, after: Report): Diff[] => {
  const names = [...new Set([...before.runs, ...after.runs].map((run) => run.run))]

  return names.map((run) => {
    const old = before.runs.find((entry) => entry.run === run) ?? null
    const now = after.runs.find((entry) => entry.run === run) ?? null
    const gap = gapOf(old, now)

    return { run, before: old, after: now, added: gap === null ? addedTo(old?.findings ?? [], now?.findings ?? []) : [], gap }
  })
}

const ASKED: Array<[keyof Asked, string]> = [['scope', '--scope'], ['maxScreens', '--max-screens'], ['open', '--open'], ['expect', '--expect']]

const shown = (value: Asked[keyof Asked]) => {
  const text = Array.isArray(value) ? value.join(' ') : String(value)

  return text === '' ? 'none' : text
}

// Options that change what is measured: with another scope or level, fewer findings is not a fix.
export const askedGaps = (before: Report, after: Report): string[] => {
  const level = before.level === after.level ? [] : [`--level ${before.level} → ${after.level}`]
  const [old, now] = [before.asked, after.asked]

  if (old === undefined && now === undefined) return level

  if (old === undefined || now === undefined) return [...level, `the ${old === undefined ? 'before' : 'after'} report does not say what was asked: audit again`]


  return [...level, ...ASKED.flatMap(([key, flag]) => (JSON.stringify(old[key]) === JSON.stringify(now[key]) ? [] : [`${flag} ${shown(old[key])} → ${shown(now[key])}`]))]
}

const countOf = (run: RunReport | null, sev: 'issue' | 'warn') => (run === null ? '-' : String(run.sum[sev]))

const diffLines = (diff: Diff) => {
  const head = `${diff.run}: issue ${countOf(diff.before, 'issue')} → ${countOf(diff.after, 'issue')} · warn ${countOf(diff.before, 'warn')} → ${countOf(diff.after, 'warn')}`
  const errors = [diff.before, diff.after].flatMap((run) => (run?.error === undefined ? [] : [`  error: ${run.error}`]))

  const gap = diff.gap === null ? [] : [`  inconclusive: ${diff.gap}`]

  return [head, ...errors, ...gap, ...diff.added.map((finding) => `  new ${finding.sev} ${finding.rule}: ${finding.els.join(', ')}`)]
}

export const diffText = (diffs: Diff[], gaps: string[] = []) => [...diffs.flatMap(diffLines), ...gaps.map((gap) => `inconclusive, the audits differ: ${gap}`)].join('\n')

// A run that failed, or that one side did not measure: its zero is not a pass.
export const hasFailedRun = (diffs: Diff[]) => diffs.some((diff) => diff.gap !== null || diff.before?.error !== undefined || diff.after?.error !== undefined)

export const hasRegression = (diffs: Diff[]) => diffs.some((diff) => diff.added.length > 0)
