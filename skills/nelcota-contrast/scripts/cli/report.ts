// The two outputs: compact JSON for the agent (few tokens, worst first) and short text for people.

import { isRecord } from '../kit/result.ts'
import type { FailOn } from './args.ts'
import { summarize, type Finding, type Summary } from './findings.ts'
import type { Scheme } from './page.ts'
import type { Plan } from './plan.ts'
import { isRule } from './rules.ts'

// checked: elements read. unseen: elements in view that left no ink, covered by something on top of them.
// large: pictures of icon-only controls too large to be judged as icons.
// notes: what was left out, so a zero is never read as a pass it was not.
// same: a dark run skipped because the page did not change in dark.
export type RunReport = {
  run: string
  vp: string
  scheme: Scheme
  checked: number
  unseen: number
  screens: number
  large?: number
  notes?: string[]
  sum: Summary
  findings: Finding[]
  shot?: string
  error?: string
  same?: boolean
}

export type Total = { issue: number; warn: number; errors: number }

// What was asked besides the page and its runs: two audits compare only when they asked the same.
export type Asked = { scope: string; maxScreens: number; open: string[]; expect: string }

// asked is absent from reports written before it was recorded.
export type Report = { v: 1; tool: 'nelcota-contrast'; target: string; level: string; asked?: Asked; total: Total; runs: RunReport[] }

const isText = (value: unknown): value is string => typeof value === 'string'

const isCount = (value: unknown) => typeof value === 'number' && Number.isInteger(value) && value >= 0

const isTexts = (value: unknown) => Array.isArray(value) && value.every(isText)

const areTexts = (record: Record<string, unknown>, names: string[]) => names.every((name) => isText(record[name]))

const areCounts = (record: Record<string, unknown>, names: string[]) => names.every((name) => isCount(record[name]))

// Fields toJson leaves out when they have nothing to say.
const isAbsentOr = (value: unknown, check: (value: unknown) => boolean) => value === undefined || check(value)

const isSeverity = (value: unknown) => value === 'issue' || value === 'warn'

const isFinding = (value: unknown) =>
  isRecord(value) &&
  areTexts(value, ['id', 'wcag', 'fg', 'fix']) &&
  isRule(value['rule']) &&
  isSeverity(value['sev']) &&
  areCounts(value, ['n']) &&
  [value['ratio'], value['need']].every(Number.isFinite) &&
  [value['els'], value['bg']].every(isTexts) &&
  isAbsentOr(value['cause'], isText)

const isSum = (value: unknown) => isRecord(value) && areCounts(value, ['issue', 'warn'])

const isFindings = (value: unknown) => Array.isArray(value) && value.every(isFinding)

const isScheme = (value: unknown) => value === 'light' || value === 'dark'

// Fields a run has only when there is something to say.
const hasExtras = (value: Record<string, unknown>) => isAbsentOr(value['notes'], isTexts) && isAbsentOr(value['error'], isText) && isAbsentOr(value['same'], (same) => same === true)

const isRun = (value: unknown) =>
  isRecord(value) &&
  areTexts(value, ['run', 'vp']) &&
  isScheme(value['scheme']) &&
  areCounts(value, ['checked', 'unseen', 'screens']) &&
  isSum(value['sum']) &&
  isFindings(value['findings']) &&
  hasExtras(value)

const isAsked = (value: unknown) => isRecord(value) && areTexts(value, ['scope', 'expect']) && areCounts(value, ['maxScreens']) && isTexts(value['open'])

// A report this version wrote, whole: compare reads every part of it.
export const isReport = (value: unknown): value is Report =>
  isRecord(value) &&
  value['v'] === 1 &&
  value['tool'] === 'nelcota-contrast' &&
  areTexts(value, ['target', 'level']) &&
  isAbsentOr(value['asked'], isAsked) &&
  Array.isArray(value['runs']) &&
  value['runs'].length > 0 &&
  value['runs'].every(isRun)

type Counts = { checked: number; unseen: number; screens: number; large?: number; notes?: string[] }

export const toRunReport = (name: { run: string; vp: string; scheme: Scheme }, counts: Counts, findings: Finding[]): RunReport => ({ ...name, ...counts, sum: summarize(findings), findings })

export const failedRun = (name: { run: string; vp: string; scheme: Scheme }, error: string): RunReport => ({ ...name, checked: 0, unseen: 0, screens: 0, sum: { issue: 0, warn: 0 }, findings: [], error })

export const sameRun = (name: { run: string; vp: string; scheme: Scheme }): RunReport => ({ ...name, checked: 0, unseen: 0, screens: 0, sum: { issue: 0, warn: 0 }, findings: [], same: true })

type Asking = Pick<Plan, 'level' | 'scope' | 'maxScreens' | 'open' | 'expect'>

export const buildReport = (target: string, { level, scope, maxScreens, open, expect }: Asking, runs: RunReport[]): Report => ({
  v: 1,
  tool: 'nelcota-contrast',
  target,
  level,
  asked: { scope, maxScreens, open, expect: expect ?? '' },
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

  if (run.same === true) return [`${label}: looks the same as light, skipped (only prefers-color-scheme was changed: open a theme set by a class with --open)`]


  const head = `${label}: ${String(run.sum.issue)} issue · ${String(run.sum.warn)} warn · ${String(run.checked)} checked · ${String(run.unseen)} covered · ${String(run.screens)} screens`
  const large = run.large === undefined ? [] : [`  not judged: ${String(run.large)} icon-only control img element(s) over 64px, check by eye`]
  const shot = run.shot === undefined ? [] : [`  shot: ${run.shot}`]

  const notes = (run.notes ?? []).map((note) => `  note: ${note}`)

  return [head, ...run.findings.flatMap(findingLines), ...large, ...notes, ...shot]
}

const openedText = (report: Report) => (report.asked === undefined || report.asked.open.length === 0 ? '' : ` · opened ${report.asked.open.join(', ')}`)

export const toText = (report: Report) => [`nelcota-contrast · ${report.target} · WCAG ${report.level.toUpperCase()}${openedText(report)}`, ...report.runs.flatMap(runLines)].join('\n')

export const exitCodeOf = (report: Report, failOn: FailOn | null) => {
  if (report.total.errors > 0) return 3

  if (failOn === 'issue' && report.total.issue > 0) return 1

  if (failOn === 'warn' && report.total.issue + report.total.warn > 0) return 1


  return 0
}
