// The two outputs: compact JSON for the agent (few tokens, worst first) and short text for people.

import { isRecord } from '../kit/result.ts'
import type { Removers } from '../probe/types.ts'
import type { FailOn } from './args.ts'
import { summarize, type Finding, type Summary } from './findings.ts'
import type { Plan } from './plan.ts'
import { isRule } from './rules.ts'

// What a run did not measure. untried: hand-made controls past the limit, whose Enter and Space were not pressed;
// removers: controls that look like they remove an item, which only --remove presses; unproven: a removal that was
// asked for and could not be made; notes: parts of the page no key press was judged in.
type Left = { notes?: string[]; untried?: number; removers?: Removers; unproven?: string[] }

export type RunReport = Left & { run: string; vp: string; stops: number; ending: string; sum: Summary; findings: Finding[]; shot?: string; error?: string }

export type Total = { issue: number; warn: number; errors: number }

// What was asked besides the page and its runs: two audits compare only when they asked the same.
// removal is there only when one was asked for.
export type Asked = Pick<Plan, 'scope' | 'maxStops' | 'openers' | 'opener' | 'activate'> & { removal?: RemovalFlags }

type RemovalFlags = Pick<Plan, 'remove' | 'setup' | 'confirm'>

// asked is absent from reports written before it was recorded.
export type Report = { v: 1; tool: 'nelcota-focus'; target: string; asked?: Asked; total: Total; runs: RunReport[] }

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
  areTexts(value, ['id', 'fix']) &&
  isRule(value['rule']) &&
  isSeverity(value['sev']) &&
  areCounts(value, ['n']) &&
  isTexts(value['els']) &&
  isAbsentOr(value['wcag'], isText) &&
  isAbsentOr(value['cause'], isText)

const isFindings = (value: unknown) => Array.isArray(value) && value.every(isFinding)

const isSum = (value: unknown) => isRecord(value) && areCounts(value, ['issue', 'warn'])

const isRun = (value: unknown) =>
  isRecord(value) &&
  areTexts(value, ['run', 'vp', 'ending']) &&
  areCounts(value, ['stops']) &&
  isSum(value['sum']) &&
  isFindings(value['findings']) &&
  [value['unproven'], value['notes']].every((texts) => isAbsentOr(texts, isTexts)) &&
  isAbsentOr(value['error'], isText)

const isRemoval = (value: unknown) => isRecord(value) && ['remove', 'setup', 'confirm'].every((name) => isTexts(value[name]))

const isAsked = (value: unknown) =>
  isRecord(value) && isAbsentOr(value['removal'], isRemoval) && areTexts(value, ['scope']) && areCounts(value, ['maxStops']) && isTexts(value['opener']) && [value['openers'], value['activate']].every((flag) => typeof flag === 'boolean')

const isRuns = (value: unknown) => Array.isArray(value) && value.length > 0 && value.every(isRun)

// A report this version wrote, whole: compare reads every part of it.
export const isReport = (value: unknown): value is Report =>
  isRecord(value) && value['v'] === 1 && value['tool'] === 'nelcota-focus' && isText(value['target']) && isAbsentOr(value['asked'], isAsked) && isRuns(value['runs'])

export const toRunReport = (run: string, vp: string, walk: Left & { stops: number; ending: string }, findings: Finding[]): RunReport => ({
  run,
  vp,
  ...walk,
  sum: summarize(findings),
  findings,
})

export const failedRun = (run: string, vp: string, error: string): RunReport => ({ run, vp, stops: 0, ending: 'error', sum: { issue: 0, warn: 0 }, findings: [], error })

export const askedOf = ({ scope, maxStops, openers, opener, activate, remove, setup, confirm }: Plan): Asked => ({
  scope,
  maxStops,
  openers,
  opener,
  activate,
  ...(remove.length > 0 ? { removal: { remove, setup, confirm } } : {}),
})

export const buildReport = (target: string, { scope, maxStops, openers, opener, activate, removal }: Asked, runs: RunReport[]): Report => ({
  v: 1,
  tool: 'nelcota-focus',
  target,
  asked: { scope, maxStops, openers, opener, activate, ...(removal === undefined ? {} : { removal }) },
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
  const head = `  ${finding.id} ${finding.sev.padEnd(5)} ${finding.rule.padEnd(17)} ${String(finding.n)} el  ${finding.wcag === null ? 'APG practice, not WCAG' : `WCAG ${finding.wcag}`}`
  const els = `     ${finding.els.join(', ')}${finding.n > finding.els.length ? ', …' : ''}`
  const cause = finding.cause === null ? [] : [`     cause: ${finding.cause}`]

  return [head, els, ...cause, `     fix: ${finding.fix}`]
}

const runLines = (run: RunReport) => {
  const label = run.run === run.vp ? run.run : `${run.run} ${run.vp}`

  if (run.error !== undefined) return [`${label}: error, ${run.error}`]


  const head = `${label}: ${String(run.sum.issue)} issue · ${String(run.sum.warn)} warn · ${String(run.stops)} tab stops (${run.ending})`
  const untried = run.untried === undefined ? [] : [`  not tried: Enter and Space on ${String(run.untried)} more hand-made control(s)`]
  const removers = run.removers === undefined ? [] : [`  not tried: ${String(run.removers.n)} control(s) that look like they remove an item (${run.removers.els.join(', ')}): --remove presses one, and deletes for real`]
  const unproven = (run.unproven ?? []).map((reason) => `  not proven: ${reason}`)
  const shot = run.shot === undefined ? [] : [`  shot: ${run.shot}`]

  const notes = (run.notes ?? []).map((note) => `  note: ${note}`)

  return [head, ...run.findings.flatMap(findingLines), ...notes, ...untried, ...removers, ...unproven, ...shot]
}

export const toText = (report: Report) => [`nelcota-focus · ${report.target}`, ...report.runs.flatMap(runLines)].join('\n')

export const exitCodeOf = (report: Report, failOn: FailOn | null) => {
  if (report.total.errors > 0 || report.runs.some((run) => run.unproven !== undefined)) return 3

  if (failOn === 'issue' && report.total.issue > 0) return 1

  if (failOn === 'warn' && report.total.issue + report.total.warn > 0) return 1


  return 0
}
