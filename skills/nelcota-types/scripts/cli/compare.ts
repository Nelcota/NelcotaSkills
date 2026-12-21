// Before and after: how many issues, warnings and type errors went, and any finding the fix created.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { fail, ok, type Result } from '../kit/result.ts'
import { isReport, type Finding, type Report } from './report.ts'

export type Diff = { before: Report; after: Report; added: Finding[] }

export const readReport = (dir: string): Result<Report> => {
  try {
    const raw = readFileSync(join(dir, 'report.json'), 'utf8').replace(/^\uFEFF/, '')
    const parsed: unknown = JSON.parse(raw)

    return isReport(parsed) ? ok(parsed) : fail(`${dir}/report.json is not a nelcota-types report`)
  } catch {
    return fail(`cannot read ${dir}/report.json`)
  }
}

// A fix edits lines, so a finding that stays may move or quote different code. Findings are counted per rule and file,
// and occurrences per rule, file and code: only a rule and file with more findings than before has new ones, and any
// finding beyond the previous count for its exact code is reported as new (catching duplicated lines).
const pairOf = (finding: Finding) => `${finding.rule}|${finding.file}`

const keyOf = (finding: Finding) => `${pairOf(finding)}|${finding.code}`

const countBy = (findings: Finding[], key: (finding: Finding) => string) => {
  const counts = new Map<string, number>()

  for (const finding of findings) counts.set(key(finding), (counts.get(key(finding)) ?? 0) + 1)

  return counts
}

export const diffReports = (before: Report, after: Report): Diff => {
  const beforePairs = countBy(before.findings, pairOf)
  const afterPairs = countBy(after.findings, pairOf)
  const remaining = countBy(before.findings, keyOf)
  const added: Finding[] = []

  for (const finding of after.findings) {
    const key = keyOf(finding)
    const left = remaining.get(key) ?? 0

    if (left > 0) {
      remaining.set(key, left - 1)

      continue
    }

    const pair = pairOf(finding)

    if ((afterPairs.get(pair) ?? 0) > (beforePairs.get(pair) ?? 0)) added.push(finding)
  }

  return { before, after, added }
}

export const hasRegression = (diff: Diff) => diff.added.length > 0 || diff.after.errors > diff.before.errors

export const diffText = (diff: Diff) => {
  const { before, after } = diff
  const head = `issue ${String(before.sum.issue)} → ${String(after.sum.issue)} · warn ${String(before.sum.warn)} → ${String(after.sum.warn)} · type errors ${String(before.errors)} → ${String(after.errors)}`
  const added = diff.added.map((finding) => `  new ${finding.level} ${finding.rule}: ${finding.file}:${String(finding.line)} ${finding.code}`)
  const errors = after.errors > before.errors ? ['  the fix added type errors: run the project tsc and fix them first'] : []

  return [head, ...added, ...errors].join('\n')
}
