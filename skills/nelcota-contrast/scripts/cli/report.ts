// The two outputs: compact JSON for the agent (few tokens, worst first) and short text for people.

import { isRecord } from '../kit/result.ts'
import type { FailOn } from './args.ts'
import { summarize, type Finding, type Summary } from './findings.ts'
import type { Scheme } from './page.ts'

// checked: elements read. unseen: elements in view that left no ink, covered by something on top of them.
// same: a dark run skipped because the page did not change in dark.
export type RunReport = {
  run: string
  vp: string
  scheme: Scheme
  checked: number
  unseen: number
  screens: number
  sum: Summary
  findings: Finding[]
  shot?: string
  error?: string
  same?: boolean
}

export type Total = { issue: number; warn: number; errors: number }

export type Report = { v: 1; tool: 'nelcota-contrast'; target: string; level: string; total: Total; runs: RunReport[] }

export const isReport = (value: unknown): value is Report => isRecord(value) && value['tool'] === 'nelcota-contrast' && Array.isArray(value['runs'])

type Counts = { checked: number; unseen: number; screens: number }

export const toRunReport = (name: { run: string; vp: string; scheme: Scheme }, counts: Counts, findings: Finding[]): RunReport => ({ ...name, ...counts, sum: summarize(findings), findings })

export const failedRun = (name: { run: string; vp: string; scheme: Scheme }, error: string): RunReport => ({ ...name, checked: 0, unseen: 0, screens: 0, sum: { issue: 0, warn: 0 }, findings: [], error })

export const sameRun = (name: { run: string; vp: string; scheme: Scheme }): RunReport => ({ ...name, checked: 0, unseen: 0, screens: 0, sum: { issue: 0, warn: 0 }, findings: [], same: true })

export const buildReport = (target: string, level: string, runs: RunReport[]): Report => ({
  v: 1,
  tool: 'nelcota-contrast',
  target,
  level,
  total: {
    issue: runs.reduce((sum, run) => sum + run.sum.issue, 0),
    warn: runs.reduce((sum, run) => sum + run.sum.warn, 0),
    errors: runs.filter((run) => run.error !== undefined).length,
  },
  runs,
})

const dropEmpty = (_key: string, value: unknown) => (value === null ? undefined : value)

export const toJson = (report: Report) => JSON.stringify(report, dropEmpty)

const findingLines = (finding: Finding) => {
  const head = `  ${finding.id} ${finding.sev.padEnd(5)} ${finding.rule.padEnd(13)} ${String(finding.ratio)}:1 of ${String(finding.need)}:1  ${String(finding.n)} el  WCAG ${finding.wcag}`
  const colors = `     ${finding.fg} on ${finding.bg.join(', ')}`
  const els = `     ${finding.els.join(', ')}${finding.n > finding.els.length ? ', …' : ''}`
  const cause = finding.cause === null ? [] : [`     cause: ${finding.cause}`]

  return [head, colors, els, ...cause, `     fix: ${finding.fix}`]
}

const runLines = (run: RunReport) => {
  const label = run.run.startsWith(run.vp) ? run.run : `${run.run} ${run.vp}`

  if (run.error !== undefined) return [`${label}: error, ${run.error}`]

  if (run.same === true) return [`${label}: looks the same as light, skipped`]


  const head = `${label}: ${String(run.sum.issue)} issue · ${String(run.sum.warn)} warn · ${String(run.checked)} checked · ${String(run.unseen)} covered · ${String(run.screens)} screens`
  const shot = run.shot === undefined ? [] : [`  shot: ${run.shot}`]

  return [head, ...run.findings.flatMap(findingLines), ...shot]
}

export const toText = (report: Report) => [`nelcota-contrast · ${report.target} · WCAG ${report.level.toUpperCase()}`, ...report.runs.flatMap(runLines)].join('\n')

export const exitCodeOf = (report: Report, failOn: FailOn | null) => {
  if (report.total.errors > 0) return 3

  if (failOn === 'issue' && report.total.issue > 0) return 1

  if (failOn === 'warn' && report.total.issue + report.total.warn > 0) return 1


  return 0
}
