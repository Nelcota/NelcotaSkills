import { expect, test } from 'bun:test'

import {
  diffReports,
  diffText,
  hasFailedRun,
  hasRegression,
} from '#skills/nelcota-forms/scripts/cli/compare.ts'
import type { Finding } from '#skills/nelcota-forms/scripts/cli/findings.ts'
import {
  buildReport,
  isReport,
  exitCodeOf,
  failedRun,
  toRunReport,
} from '#skills/nelcota-forms/scripts/cli/report.ts'

const finding = (overrides: Partial<Finding>): Finding => ({
  id: 'F1',
  rule: 'mask-breaks',
  sev: 'issue',
  ref: 'UX',
  n: 1,
  els: ['#cpf'],
  cause: 'pasting "123.456.789-09" left "123.456.789"',
  fix: 'Format from the digits.',
  ...overrides,
})

const counted = { forms: 1, fields: 3, notes: [] }

const reportOf = (findings: Finding[]) =>
  buildReport('page.html', [toRunReport('phone', '390x844', counted, findings)])

test('a fix that changes what a finding quotes is not a new finding', () => {
  const before = reportOf([finding({})])
  const after = reportOf([finding({ cause: 'typing "12345678909" left "1234567890"' })])
  const diffs = diffReports(before, after)

  expect(hasRegression(diffs)).toBe(false)
  expect(diffText(diffs)).toBe('phone: issue 1 → 1 · warn 0 → 0')
})

test('the same rule on another element is a new finding, and is listed', () => {
  const diffs = diffReports(reportOf([finding({})]), reportOf([finding({ els: ['#cep'] })]))

  expect(hasRegression(diffs)).toBe(true)
  expect(diffText(diffs)).toContain('new issue mask-breaks: #cep')
})

test('a run that failed is never a pass, in compare or in the exit code', () => {
  const broken = buildReport('page.html', [
    failedRun('phone', '390x844', 'the page did not load'),
  ])
  const diffs = diffReports(reportOf([]), broken)

  expect(hasFailedRun(diffs)).toBe(true)
  expect(diffText(diffs)).toContain('error: the page did not load')
  expect(exitCodeOf(broken, 'none')).toBe(3)
  expect(exitCodeOf(reportOf([finding({})]), 'issue')).toBe(1)
  expect(exitCodeOf(reportOf([finding({ sev: 'warn' })]), 'issue')).toBe(0)
  expect(exitCodeOf(reportOf([finding({ sev: 'warn' })]), 'warn')).toBe(1)
})

test('a missing viewport or an invalid finding cannot pass comparison', () => {
  const phone = reportOf([])
  const desktop = buildReport('page.html', [toRunReport('desktop', '1280x800', counted, [])])
  const diffs = diffReports(phone, desktop)

  expect(hasFailedRun(diffs)).toBe(true)
  expect(diffText(diffs)).toContain('not in the after report')
  expect(isReport({ ...phone, runs: [null] })).toBe(false)
  expect(isReport({ ...phone, runs: [{ ...phone.runs[0], findings: [null] }] })).toBe(false)
})

test('changing submit coverage or narrowing scope invalidates the comparison', () => {
  const before = reportOf([])

  for (const asked of [
    { scope: 'body', submit: false },
    { scope: '#other', submit: true },
  ]) {
    const diffs = diffReports(before, { ...before, asked })

    expect(hasFailedRun(diffs)).toBe(true)
    expect(diffText(diffs)).toContain('--no-submit')
  }
})
