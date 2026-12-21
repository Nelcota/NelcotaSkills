// compare never calls less coverage a fix, and never reads a file that is not a whole report.

import { afterAll, expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  groupFindings,
  type Finding,
  type Observation,
} from '#skills/nelcota-focus/scripts/cli/findings.ts'
import {
  buildReport,
  isReport,
  toJson,
  toRunReport,
  toText,
  type Report,
} from '#skills/nelcota-focus/scripts/cli/report.ts'

import { removeDir } from '../remove-dir.ts'

const CLI = fileURLToPath(
  new URL('../../../skills/nelcota-focus/scripts/focus.ts', import.meta.url),
)
const ASKED = { scope: 'body', maxStops: 200, openers: true, opener: [], activate: true }
const work = mkdtempSync(join(tmpdir(), 'focus-compare-'))

const NO_RING: Observation = { rule: 'no-ring', sel: '#a', cause: null }

const run = (name: string, findings: Finding[] = []) =>
  toRunReport(name, name, { stops: 4, ending: 'complete' }, findings)

const count = { next: 0 }

const save = (text: string) => {
  count.next += 1

  const dir = join(work, String(count.next))

  mkdirSync(dir)
  writeFileSync(join(dir, 'report.json'), text)

  return dir
}

const compare = (before: string, after: string) => {
  const result = spawnSync(process.execPath, [CLI, 'compare', save(before), save(after)], {
    encoding: 'utf8',
  })

  return { code: result.status, stdout: result.stdout, stderr: result.stderr }
}

const compared = (before: Report, after: Report) => compare(toJson(before), toJson(after))

test('a width left out on either side is inconclusive, not a fix', () => {
  const both = buildReport('page', ASKED, [
    run('1280x800'),
    run('390x844', groupFindings([NO_RING])),
  ])
  const single = buildReport('page', ASKED, [run('1280x800')])
  const lost = compared(both, single)

  expect(lost.code).toBe(3)
  expect(lost.stdout).toContain('inconclusive: not in the after report')
  expect(compared(single, both).code).toBe(3)
  expect(compared(both, both).code).toBe(0)
})

test('audits that asked for different things are inconclusive', () => {
  const runs = [run('1280x800')]
  const base = buildReport('page', ASKED, runs)
  const closed = compared(base, buildReport('page', { ...ASKED, openers: false }, runs))
  const { asked, ...unknown } = base

  expect(asked).toBeDefined()
  expect(closed.code).toBe(3)
  expect(closed.stdout).toContain('opening controls true → false')
  expect(compared(base, buildReport('page', { ...ASKED, opener: ['#a'] }, runs)).code).toBe(3)
  expect(compared(base, buildReport('page', { ...ASKED, activate: false }, runs)).code).toBe(3)
  expect(compared(base, unknown).code).toBe(3)
  expect(compared(unknown, unknown).code).toBe(0)
})

test('a warning that became an issue is new, and the other way round is not', () => {
  const report = (sev: 'issue' | 'warn') =>
    buildReport('page', ASKED, [run('1280x800', groupFindings([{ ...NO_RING, sev }]))])

  expect(compared(report('warn'), report('issue')).code).toBe(1)
  expect(compared(report('issue'), report('warn')).code).toBe(0)
})

test('a broken report is a usage error that names the file', () => {
  const [found] = groupFindings([NO_RING])
  const good = buildReport('page', ASKED, [run('1280x800', groupFindings([NO_RING]))])
  const [whole] = good.runs
  const broken: unknown[] = [
    { ...good, runs: [null] },
    { ...good, runs: [] },
    { ...good, v: 2 },
    { ...good, tool: 'nelcota-contrast' },
    { ...good, asked: { scope: 'body' } },
    { ...good, runs: [{ ...whole, sum: null }] },
    { ...good, runs: [{ ...whole, findings: [null] }] },
    { ...good, runs: [{ ...whole, findings: [{ ...found, els: null }] }] },
    { ...good, runs: [{ ...whole, findings: [{ ...found, rule: 'unknown' }] }] },
  ]
  const result = compare(toJson(good), JSON.stringify(broken[0]))

  expect(isReport(JSON.parse(toJson(good)))).toBe(true)
  expect(broken.map((report) => isReport(report))).toEqual(broken.map(() => false))
  expect(result.code).toBe(2)
  expect(result.stderr).toContain('is not a nelcota-focus report')
})

test('a rule from the APG is never shown as a WCAG failure', () => {
  const findings = groupFindings([
    NO_RING,
    { rule: 'no-arrows', sel: '#menu', cause: null },
    { rule: 'no-escape', sel: '#menu', cause: null },
  ])
  const report = buildReport('page', ASKED, [run('1280x800', findings)])
  const lines = toText(report)
    .split('\n')
    .filter((line) => /^ {2}F\d/.test(line))

  expect(lines.map((line) => line.split(' el  ')[1])).toEqual([
    'WCAG 2.4.7',
    'APG practice, not WCAG',
    'APG practice, not WCAG',
  ])
  expect(findings.map((finding) => finding.apg)).toEqual([undefined, true, true])
})

afterAll(() => removeDir(work))
