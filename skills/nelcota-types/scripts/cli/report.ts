// The report: JSON for tools and CI, text for a person or an agent, and the exit code.

import { isRecord } from '../kit/result.ts'
import { fixOf, RULES, type Level, type RuleName } from '../rules/catalog.ts'
import type { FailOn } from './args.ts'

export type Finding = {
  id: string
  rule: RuleName
  level: Level
  file: string
  line: number
  column: number
  code: string
  cause: string
  root: string | null
  sites: string[]
}

export type Report = {
  tool: 'nelcota-types'
  typescript: { version: string; api: 'native' | 'classic' }
  tsconfig: string
  files: number
  // Files in scope that were not audited: tests (unless --tests) and generated code.
  skipped: { tests: number; generated: number }
  // Type errors the project has now, as its tsc reports them: a fix must not raise this.
  errors: number
  // Recommended strict flags the project does not turn on; `flags` measures each.
  missingFlags: string[]
  sum: Record<Level, number>
  findings: Finding[]
  // How to fix each rule that has findings.
  fixes: Partial<Record<RuleName, string>>
}

const isFiniteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

const isStringList = (value: unknown): value is string[] => Array.isArray(value) && value.every((item) => typeof item === 'string')

const isFindingMeta = (item: Record<string, unknown>) =>
  typeof item['id'] === 'string' &&
  typeof item['rule'] === 'string' &&
  Object.hasOwn(RULES, item['rule']) &&
  (item['level'] === 'issue' || item['level'] === 'warn') &&
  typeof item['cause'] === 'string'

const isFindingPlace = (item: Record<string, unknown>) =>
  typeof item['file'] === 'string' && isFiniteNumber(item['line']) && isFiniteNumber(item['column']) && typeof item['code'] === 'string'

const isFinding = (item: unknown): item is Finding =>
  isRecord(item) && isFindingMeta(item) && isFindingPlace(item) && (item['root'] === null || typeof item['root'] === 'string') && isStringList(item['sites'])

const isTypeScriptInfo = (value: unknown) =>
  isRecord(value) && typeof value['version'] === 'string' && (value['api'] === 'native' || value['api'] === 'classic')

const isSkipped = (value: unknown) => isRecord(value) && isFiniteNumber(value['tests']) && isFiniteNumber(value['generated'])

const isSum = (value: unknown) => isRecord(value) && isFiniteNumber(value['issue']) && isFiniteNumber(value['warn'])

const isFixes = (value: unknown) => isRecord(value) && Object.values(value).every((entry) => typeof entry === 'string')

const isReportMeta = (value: Record<string, unknown>) =>
  value['tool'] === 'nelcota-types' &&
  (value['v'] === undefined || value['v'] === 1) &&
  isTypeScriptInfo(value['typescript']) &&
  typeof value['tsconfig'] === 'string' &&
  isFiniteNumber(value['files'])

const isReportCounts = (value: Record<string, unknown>) =>
  isSkipped(value['skipped']) && isFiniteNumber(value['errors']) && isStringList(value['missingFlags']) && isSum(value['sum']) && isFixes(value['fixes'])

export const isReport = (value: unknown): value is Report =>
  isRecord(value) && isReportMeta(value) && isReportCounts(value) && Array.isArray(value['findings']) && value['findings'].every(isFinding)

const LEVEL_ORDER: Level[] = ['issue', 'warn']

// The first comparison that tells two findings apart.
const firstDifference = (differences: number[]) => differences.find((difference) => difference !== 0) ?? 0

const compareFindings = (left: Omit<Finding, 'id'>, right: Omit<Finding, 'id'>) =>
  firstDifference([LEVEL_ORDER.indexOf(left.level) - LEVEL_ORDER.indexOf(right.level), left.rule.localeCompare(right.rule), left.file.localeCompare(right.file), left.line - right.line, left.column - right.column])

type ReportInput = Omit<Report, 'tool' | 'sum' | 'findings' | 'fixes'> & { findings: Omit<Finding, 'id'>[]; dependencies: string[] }

export const buildReport = (input: ReportInput): Report => {
  const { dependencies, ...rest } = input
  const findings = [...input.findings].sort(compareFindings).map((finding, index) => ({ id: `F${String(index + 1)}`, ...finding }))
  const rules = [...new Set(findings.map((finding) => finding.rule))]

  return {
    tool: 'nelcota-types',
    ...rest,
    sum: { issue: findings.filter((finding) => finding.level === 'issue').length, warn: findings.filter((finding) => finding.level === 'warn').length },
    findings,
    fixes: Object.fromEntries(rules.map((rule) => [rule, fixOf(rule, dependencies)])),
  }
}

export const levelOf = (rule: RuleName): Level => RULES[rule]

export const toJson = (value: unknown) => JSON.stringify(value)

const findingLines = (finding: Finding) => [
  `  ${finding.id} ${finding.level} ${finding.rule} ${finding.file}:${String(finding.line)}:${String(finding.column)}`,
  `     ${finding.code}`,
  `     ${finding.cause}`,
  ...(finding.sites.length === 0 ? [] : [`     calls: ${finding.sites.join(', ')}`]),
]

// Findings that share a root: fixing it once fixes all of them.
const rootLines = (findings: Finding[]) => {
  const counts = new Map<string, number>()

  for (const finding of findings) {
    if (finding.root !== null) counts.set(finding.root, (counts.get(finding.root) ?? 0) + 1)
  }

  const shared = [...counts].filter(([, count]) => count > 1).sort((left, right) => right[1] - left[1])

  return shared.length === 0 ? [] : ['roots:', ...shared.map(([root, count]) => `  ${root}: ${String(count)} findings`)]
}

export const toText = (report: Report) => {
  const skipped = report.skipped.tests + report.skipped.generated === 0 ? '' : ` (skipped: ${String(report.skipped.tests)} test, ${String(report.skipped.generated)} generated)`
  const head = `TypeScript ${report.typescript.version} (${report.typescript.api}) · ${String(report.files)} file(s)${skipped} · ${String(report.errors)} type error(s) · ${String(report.sum.issue)} issue · ${String(report.sum.warn)} warn`
  const flags = report.missingFlags.length === 0 ? [] : [`flags off: ${report.missingFlags.join(', ')} (the flags command measures each)`]
  const fixes = Object.entries(report.fixes).map(([rule, fix]) => `  ${rule}: ${fix}`)

  return [head, ...report.findings.flatMap(findingLines), ...rootLines(report.findings), ...flags, ...(fixes.length === 0 ? [] : ['fixes:', ...fixes])].join('\n')
}

export const exitCodeOf = (report: Report, failOn: FailOn) => {
  if (failOn === 'issue' && report.sum.issue > 0) return 1

  if (failOn === 'warn' && report.sum.issue + report.sum.warn > 0) return 1


  return 0
}
