// Regression tests for compare duplicate multiplicity, report validation and UTF-8 BOM handling.

import { afterAll, expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import {
  diffReports,
  diffText,
  hasRegression,
  readReport,
} from '#skills/nelcota-types/scripts/cli/compare.ts'
import { isReport, type Report } from '#skills/nelcota-types/scripts/cli/report.ts'
import { stripJsonc } from '#skills/nelcota-types/scripts/engine/tsconfig.ts'

import { removeDir } from '../remove-dir.ts'
import { audit, SKILL, summaryOf, TYPESCRIPTS, writeProject } from './project.ts'

const TIMEOUT = 60_000
const CLI = join(SKILL, 'scripts', 'types.ts')
const made: string[] = []

const tempDir = (prefix: string) => {
  const dir = mkdtempSync(join(tmpdir(), prefix))

  made.push(dir)

  return dir
}

const run = (args: string[]) =>
  spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' })

afterAll(async () => {
  await Promise.all(made.map((dir) => removeDir(dir)))
})

const reportOf = (findings: Report['findings'], errors = 0): Report => ({
  tool: 'nelcota-types',
  typescript: { version: '7.0.2', api: 'native' },
  tsconfig: 'tsconfig.json',
  files: 1,
  skipped: { tests: 0, generated: 0 },
  errors,
  missingFlags: [],
  sum: {
    issue: findings.filter((entry) => entry.level === 'issue').length,
    warn: findings.filter((entry) => entry.level === 'warn').length,
  },
  findings,
  fixes: {},
})

const finding = (code: string, line: number, id = 'F1'): Report['findings'][number] => ({
  id,
  rule: 'unchecked-any',
  level: 'issue',
  file: 'app.ts',
  line,
  column: 31,
  code,
  cause: 'JSON.parse() is `any`',
  root: 'JSON.parse()',
  sites: [],
})

test('compare: duplicating an identical line in the same file is caught as a regression, while moving lines is not', () => {
  const line = 'const order: {email:string} = JSON.parse("{}")'
  const one = reportOf([finding(line, 2, 'F1')])
  const moved = reportOf([finding(line, 10, 'F1')])
  const duplicated = reportOf([finding(line, 2, 'F1'), finding(line, 6, 'F2')])
  const movedPair = reportOf([finding(line, 4, 'F1'), finding(line, 12, 'F2')])

  expect(hasRegression(diffReports(one, moved))).toBe(false)
  expect(hasRegression(diffReports(duplicated, movedPair))).toBe(false)

  const dupDiff = diffReports(one, duplicated)

  expect(hasRegression(dupDiff)).toBe(true)
  expect(dupDiff.added).toHaveLength(1)
  expect(dupDiff.added[0]?.line).toBe(6)
  expect(diffText(dupDiff)).toContain('issue 1 → 2')
  expect(diffText(dupDiff)).toContain('new issue unchecked-any: app.ts:6')

  const beforeDir = tempDir('types-dup-before-')
  const afterDir = tempDir('types-dup-after-')

  writeFileSync(join(beforeDir, 'report.json'), JSON.stringify(one))
  writeFileSync(join(afterDir, 'report.json'), JSON.stringify(duplicated))

  const cli = run(['compare', beforeDir, afterDir])

  expect(cli.status).toBe(1)
  expect(cli.stdout).toContain('new issue unchecked-any: app.ts:6')
})

test('report validation: rejects malformed findings, sums and versions with exit 2 instead of crashing', () => {
  const valid = reportOf([finding('const x: T = JSON.parse("{}")', 1)])

  expect(isReport(valid)).toBe(true)
  expect(isReport({ ...valid, v: 1 })).toBe(true)
  expect(isReport({ ...valid, v: 2 })).toBe(false)
  expect(isReport({ ...valid, findings: [null] })).toBe(false)
  expect(isReport({ ...valid, findings: [{ ...valid.findings[0], rule: 'made-up' }] })).toBe(
    false,
  )
  expect(isReport({ ...valid, sum: { issue: 1 } })).toBe(false)
  expect(isReport({ ...valid, typescript: null })).toBe(false)

  const okDir = tempDir('types-valid-')
  const badDir = tempDir('types-bad-')
  const bomDir = tempDir('types-bom-')

  writeFileSync(join(okDir, 'report.json'), JSON.stringify(valid))
  writeFileSync(join(badDir, 'report.json'), JSON.stringify({ ...valid, findings: [null] }))
  writeFileSync(join(bomDir, 'report.json'), `\uFEFF${JSON.stringify(valid)}`)

  expect(readReport(badDir).ok).toBe(false)
  expect(readReport(bomDir).ok).toBe(true)

  const badCli = run(['compare', okDir, badDir])

  expect(badCli.status).toBe(2)
  expect(badCli.stderr).toContain('is not a nelcota-types report')
})

test('stripJsonc handles a leading UTF-8 BOM', () => {
  expect(JSON.parse(stripJsonc('\uFEFF{ "include": ["src"], }'))).toEqual({
    include: ['src'],
  })
})

test.each(TYPESCRIPTS)(
  'audit accepts tsconfig.json and package.json with a UTF-8 BOM (TypeScript $name)',
  ({ dir: typescript }) => {
    const dir = writeProject({
      'src/app.ts': 'export const order: { id: string } = JSON.parse("{}")\n',
    })

    made.push(dir)

    const tsconfigPath = join(dir, 'tsconfig.json')
    const packagePath = join(dir, 'package.json')

    writeFileSync(tsconfigPath, `\uFEFF${readFileSync(tsconfigPath, 'utf8')}`)
    writeFileSync(packagePath, `\uFEFF${readFileSync(packagePath, 'utf8')}`)

    const report = audit(dir, typescript)

    expect(summaryOf(report)).toEqual(['unchecked-any src/app.ts:1'])
  },
  TIMEOUT,
)
