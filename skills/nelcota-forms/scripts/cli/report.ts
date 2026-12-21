// The two outputs: compact JSON for the agent (few tokens, worst first) and short text for people.

import { isRecord } from '../kit/result.ts'
import type { FailOn } from './args.ts'
import { isRule } from './rules.ts'
import { summarize, type Finding, type Summary } from './findings.ts'

// notes: checks that could not run on this page and why, so a zero is never read as a pass it was not.
export type RunReport = { run: string; vp: string; forms: number; fields: number; sum: Summary; findings: Finding[]; notes: string[]; shot?: string; error?: string }

export type Total = { issue: number; warn: number; errors: number }

type Asked = { scope: string; submit: boolean }

export type Report = { asked?: Asked; v: 1; tool: 'nelcota-forms'; target: string; total: Total; runs: RunReport[] }

const isStrings = (list: unknown) => Array.isArray(list) && list.every((entry) => typeof entry === 'string')

const isCount = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0

const hasCounts = (value: unknown, keys: string[]) => isRecord(value) && keys.every((key) => isCount(value[key]))

const hasText = (value: Record<string, unknown>, keys: string[]) => keys.every((key) => typeof value[key] === 'string')

const optionalText = (value: unknown) => value === undefined || typeof value === 'string'

const runHeader = (run: Record<string, unknown>) => hasText(run, ['run', 'vp']) && optionalText(run['shot']) && optionalText(run['error'])

const validItem = (item: unknown) => isRecord(item) && isStrings(item['els']) && isRule(item['rule']) && (item['sev'] === 'issue' || item['sev'] === 'warn') && hasText(item, ['id', 'ref', 'fix']) && isCount(item['n'])

const validRun = (run: unknown) => isRecord(run) && runHeader(run) && hasCounts(run, ['forms', 'fields']) && hasCounts(run['sum'], ['issue', 'warn']) && isStrings(run['notes']) && Array.isArray(run['findings']) && run['findings'].every(validItem)

const validRuns = (runs: unknown) => Array.isArray(runs) && runs.length > 0 && runs.every(validRun)

const validAsked = (value: unknown) => value === undefined || (isRecord(value) && typeof value['scope'] === 'string' && typeof value['submit'] === 'boolean')

export const isReport = (value: unknown): value is Report => isRecord(value) && value['tool'] === 'nelcota-forms' && value['v'] === 1 && typeof value['target'] === 'string' && hasCounts(value['total'], ['issue', 'warn', 'errors']) && validRuns(value['runs']) && validAsked(value['asked'])

export type Counted = { forms: number; fields: number; notes: string[] }

export const toRunReport = (run: string, vp: string, counted: Counted, findings: Finding[]): RunReport => ({
  run,
  vp,
  ...counted,
  sum: summarize(findings),
  findings,
})

export const failedRun = (run: string, vp: string, error: string): RunReport => ({ run, vp, forms: 0, fields: 0, sum: { issue: 0, warn: 0 }, findings: [], notes: [], error })

export const buildReport = (target: string, runs: RunReport[], { scope, submit }: Asked = { scope: 'body', submit: true }): Report => ({
  asked: { scope, submit },
  v: 1,
  tool: 'nelcota-forms',
  target,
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
  const head = `  ${finding.id} ${finding.sev.padEnd(5)} ${finding.rule.padEnd(17)} ${String(finding.n)} el  ${finding.ref}`
  const els = `     ${finding.els.join(', ')}${finding.n > finding.els.length ? ', …' : ''}`
  const cause = finding.cause === null ? [] : [`     cause: ${finding.cause}`]

  return [head, els, ...cause, `     fix: ${finding.fix}`]
}

const runLines = (run: RunReport) => {
  const label = run.run === run.vp ? run.run : `${run.run} ${run.vp}`

  if (run.error !== undefined) return [`${label}: error, ${run.error}`]


  const head = `${label}: ${String(run.sum.issue)} issue · ${String(run.sum.warn)} warn · ${String(run.forms)} form(s), ${String(run.fields)} field(s)`
  const notes = run.notes.map((note) => `  note: ${note}`)
  const shot = run.shot === undefined ? [] : [`  shot: ${run.shot}`]

  return [head, ...run.findings.flatMap(findingLines), ...notes, ...shot]
}

export const toText = (report: Report) => [`nelcota-forms · ${report.target}`, ...report.runs.flatMap(runLines)].join('\n')

export const exitCodeOf = (report: Report, failOn: FailOn | null) => {
  if (report.total.errors > 0) return 3

  if (failOn === 'issue' && report.total.issue > 0) return 1

  if (failOn === 'warn' && report.total.issue + report.total.warn > 0) return 1


  return 0
}
