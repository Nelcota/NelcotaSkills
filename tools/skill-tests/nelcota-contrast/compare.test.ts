// compare never calls less coverage a fix, and never reads a file that is not a whole report.

import { afterAll, expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import type { Finding } from '#skills/nelcota-contrast/scripts/cli/findings.ts'
import {
  buildReport,
  isReport,
  toJson,
  toRunReport,
  type Report,
} from '#skills/nelcota-contrast/scripts/cli/report.ts'

import { removeDir } from '../remove-dir.ts'

const CLI = fileURLToPath(
  new URL('../../../skills/nelcota-contrast/scripts/contrast.ts', import.meta.url),
)
const ASKED = { level: 'aa' as const, scope: 'body', maxScreens: 8, open: [], expect: null }
const work = mkdtempSync(join(tmpdir(), 'contrast-compare-'))

const finding = (extra: Partial<Finding> = {}): Finding => ({
  id: 'F1',
  rule: 'text',
  sev: 'issue',
  wcag: '1.4.3',
  n: 1,
  els: ['p'],
  ratio: 2.5,
  need: 4.5,
  fg: '#aaaaaa',
  bg: ['#ffffff'],
  cause: 'color: var(--muted) in .a in app.css:10, and 2 more rules reading it',
  fix: 'fix it',
  ...extra,
})

const run = (name: string, findings: Finding[] = []) =>
  toRunReport(
    { run: name, vp: name, scheme: 'light' },
    { checked: 10, unseen: 0, screens: 1 },
    findings,
  )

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

test('a width or a scheme left out on either side is inconclusive, not a fix', () => {
  const both = buildReport('page', ASKED, [run('1280x800'), run('390x844', [finding()])])
  const single = buildReport('page', ASKED, [run('1280x800')])
  const lost = compared(both, single)

  expect(lost.code).toBe(3)
  expect(lost.stdout).toContain('inconclusive: not in the after report')
  expect(compared(single, both)).toMatchObject({ code: 3 })
  expect(compared(both, both).code).toBe(0)
})

test('audits that asked for different things are inconclusive', () => {
  const runs = [run('1280x800')]
  const base = buildReport('page', ASKED, runs)

  const opened = buildReport('page', { ...ASKED, open: ['#menu'], expect: '#list' }, runs)
  const { asked, ...unknown } = base

  expect(asked).toBeDefined()
  expect(compared(opened, base)).toMatchObject({ code: 3 })
  expect(compared(opened, base).stdout).toContain('--open #menu → none')
  expect(compared(base, buildReport('page', { ...ASKED, scope: 'main' }, runs)).code).toBe(3)
  expect(compared(base, buildReport('page', { ...ASKED, level: 'aaa' }, runs)).code).toBe(3)
  expect(compared(base, unknown).code).toBe(3)
  expect(compared(unknown, unknown).code).toBe(0)
})

test('a rule that only moved to another line is the same finding, a warning made worse is not', () => {
  const report = (extra: Partial<Finding>) =>
    buildReport('page', ASKED, [run('1280x800', [finding(extra)])])

  const moved = { cause: 'color: var(--muted) in .a in app.css:14, and 1 more rule reading it' }

  expect(compared(report({}), report(moved)).code).toBe(0)
  expect(compared(report({ sev: 'warn' }), report({})).code).toBe(1)
  expect(compared(report({}), report({ sev: 'warn' })).code).toBe(0)
})

test('a broken report is a usage error that names the file', () => {
  const good = buildReport('page', ASKED, [run('1280x800', [finding()])])
  const [whole] = good.runs
  const broken: unknown[] = [
    { ...good, runs: [null] },
    { ...good, runs: [] },
    { ...good, v: 2 },
    { ...good, tool: 'nelcota-focus' },
    { ...good, asked: { scope: 'body' } },
    { ...good, runs: [{ ...whole, sum: null }] },
    { ...good, runs: [{ ...whole, findings: [null] }] },
    { ...good, runs: [{ ...whole, findings: [{ ...finding(), els: null }] }] },
    { ...good, runs: [{ ...whole, findings: [{ ...finding(), rule: 'unknown' }] }] },
  ]
  const result = compare(toJson(good), JSON.stringify(broken[0]))

  expect(isReport(JSON.parse(toJson(good)))).toBe(true)
  expect(broken.map((report) => isReport(report))).toEqual(broken.map(() => false))
  expect(result.code).toBe(2)
  expect(result.stderr).toContain('is not a nelcota-contrast report')
})

afterAll(() => removeDir(work))
