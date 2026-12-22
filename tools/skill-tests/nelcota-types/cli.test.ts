// The CLI around the rules: flags, tsconfig files, which files are audited, the examples, compare and flags.

import { afterAll, expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { parseArgs } from '#skills/nelcota-types/scripts/cli/args.ts'
import {
  diffReports,
  diffText,
  hasRegression,
} from '#skills/nelcota-types/scripts/cli/compare.ts'
import { exitCodeOf, type Report } from '#skills/nelcota-types/scripts/cli/report.ts'
import { projectConfigs, stripJsonc } from '#skills/nelcota-types/scripts/engine/tsconfig.ts'

import { removeDir } from '../remove-dir.ts'
import { audit, flagsOf, SKILL, summaryOf, TYPESCRIPTS, writeProject } from './project.ts'

const TIMEOUT = 60_000
const CLI = join(SKILL, 'scripts', 'types.ts')
const made: string[] = []

const project = (
  files: Record<string, string>,
  options: Parameters<typeof writeProject>[1] = {},
) => {
  const dir = writeProject(files, options)

  made.push(dir)

  return dir
}

afterAll(async () => {
  await Promise.all(made.map((dir) => removeDir(dir)))
})

test('flags are read in either form, and a typo stops the run', () => {
  const parsed = parseArgs([
    'audit',
    'app',
    '--scope=src/api',
    '--scope',
    'src/view',
    '--tests',
    '--fail-on',
    'issue',
    '--format',
    'text',
  ])

  expect(parsed).toMatchObject({
    ok: true,
    value: {
      command: 'audit',
      positional: ['app'],
      flags: { scope: ['src/api', 'src/view'], tests: true, failOn: 'issue', format: 'text' },
    },
  })
  expect(parseArgs(['audit', '--test']).ok).toBe(false)
  expect(parseArgs(['audit', '--fail-on', 'error']).ok).toBe(false)
  expect(parseArgs(['audit', '--scope']).ok).toBe(false)
  expect(parseArgs(['lint']).ok).toBe(false)
  expect(parseArgs([])).toMatchObject({ ok: true, value: { command: 'help' } })
})

test('tsconfig comments and trailing commas go, strings with // stay', () => {
  const source =
    '{\n  // a comment\n  "paths": { "#/*": ["./src/*"], }, /* block */\n  "url": "http://x",\n}'

  expect(JSON.parse(stripJsonc(source))).toEqual({
    paths: { '#/*': ['./src/*'] },
    url: 'http://x',
  })
})

test('a solution tsconfig is replaced by the projects it references', () => {
  const dir = mkdtempSync(join(tmpdir(), 'types-solution-'))

  made.push(dir)
  mkdirSync(join(dir, 'app'))
  mkdirSync(join(dir, 'lib'))
  writeFileSync(
    join(dir, 'tsconfig.json'),
    '{ "files": [], "references": [{ "path": "./app" }, { "path": "./lib/tsconfig.json" }] }',
  )
  writeFileSync(
    join(dir, 'app', 'tsconfig.json'),
    '{ "include": ["."], "references": [{ "path": "../lib" }] }',
  )
  writeFileSync(join(dir, 'lib', 'tsconfig.json'), '{ "include": ["."] }')

  expect(projectConfigs(join(dir, 'tsconfig.json'))).toEqual({
    ok: true,
    value: [join(dir, 'app', 'tsconfig.json'), join(dir, 'lib', 'tsconfig.json')],
  })
  expect(projectConfigs(join(dir, 'missing.json')).ok).toBe(false)
})

const run = (args: string[]) =>
  spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' })

test('the CLI starts, and a usage error exits 2 without a stack', () => {
  expect(run(['--help']).status).toBe(0)

  const typo = run(['audit', '--no-tests'])

  expect(typo.status).toBe(2)
  expect(typo.stderr).toContain('unknown flag --no-tests')

  const lonely = project({ 'src/a.ts': 'export const a = 1\n' })
  const missing = spawnSync(
    process.execPath,
    [CLI, 'audit', lonely, '--typescript', join(lonely, 'nowhere')],
    { encoding: 'utf8' },
  )

  expect(missing.status).toBe(2)
  expect(missing.stderr).toContain('no typescript package at')
})

test.each(TYPESCRIPTS)(
  'the broken example shows every planted lie, the fixed one audits clean (TypeScript $name)',
  ({ dir: typescript }) => {
    const broken = audit(join(SKILL, 'examples', 'orders'), typescript)
    const fixed = audit(join(SKILL, 'examples', 'orders-fixed'), typescript)

    expect(broken.sum).toEqual({ issue: 6, warn: 5 })
    expect(new Set(broken.findings.map((finding) => finding.rule))).toEqual(
      new Set([
        'double-cast',
        'generic-cast',
        'narrowing-cast',
        'non-exhaustive',
        'ts-ignore',
        'unchecked-any',
        'any-inferred',
        'default-swallows',
        'explicit-any',
        'non-null',
      ]),
    )
    expect(broken.errors).toBe(0)
    expect(fixed.sum).toEqual({ issue: 0, warn: 0 })
    expect(fixed.errors).toBe(0)
    expect(hasRegression(diffReports(broken, fixed))).toBe(false)
  },
  TIMEOUT,
)

test.each(TYPESCRIPTS)(
  'tests and generated files are skipped and counted; --tests and --scope choose what is audited (TypeScript $name)',
  ({ dir: typescript }) => {
    const lie = 'export const order = JSON.parse("{}") as { id: string }\n'
    const dir = project({
      'src/api.ts': lie,
      'src/api.test.ts': lie,
      'src/routes.gen.ts': lie,
      'src/legacy/old.ts': `// @generated by a tool\n${lie}`,
    })
    const plain = audit(dir, typescript)
    const withTests = audit(dir, typescript, ['--tests'])
    const scoped = audit(dir, typescript, ['--tests', '--scope', 'src/api.test.ts'])

    expect(summaryOf(plain)).toEqual(['unchecked-any src/api.ts:1'])
    expect(plain.skipped).toEqual({ tests: 1, generated: 2 })
    expect(summaryOf(withTests)).toEqual([
      'unchecked-any src/api.test.ts:1',
      'unchecked-any src/api.ts:1',
    ])
    expect(summaryOf(scoped)).toEqual(['unchecked-any src/api.test.ts:1'])
  },
  TIMEOUT,
)

test.each(TYPESCRIPTS)(
  'flags counts the errors each missing flag would raise, and leaves no file behind (TypeScript $name)',
  ({ dir: typescript }) => {
    const dir = project(
      { 'src/list.ts': 'export const first = (items: string[]) => items[0].length\n' },
      { compilerOptions: { noUncheckedIndexedAccess: false } },
    )
    const report = flagsOf(dir, typescript)

    expect(report.baseline).toBe(0)
    expect(report.flags.find((cost) => cost.flag === 'noUncheckedIndexedAccess')).toMatchObject(
      { errors: 1, files: ['src/list.ts'] },
    )
    expect(report.flags.find((cost) => cost.flag === 'noImplicitReturns')).toMatchObject({
      errors: 0,
      files: [],
    })
    expect(readdirSync(dir).filter((name) => name.startsWith('tsconfig.nelcota'))).toEqual([])
    expect(existsSync(join(dir, 'tsconfig.json'))).toBe(true)
  },
  TIMEOUT,
)

const reportOf = (findings: Report['findings'], errors = 0): Report => ({
  tool: 'nelcota-types',
  typescript: { version: '7.0.0', api: 'native' },
  tsconfig: 'tsconfig.json',
  files: 1,
  skipped: { tests: 0, generated: 0 },
  errors,
  missingFlags: [],
  sum: {
    issue: findings.filter((finding) => finding.level === 'issue').length,
    warn: findings.filter((finding) => finding.level === 'warn').length,
  },
  findings,
  fixes: {},
})

const finding = (code: string, line: number): Report['findings'][number] => ({
  id: 'F1',
  rule: 'narrowing-cast',
  level: 'issue',
  file: 'src/a.ts',
  line,
  column: 1,
  code,
  cause: '',
  root: null,
  sites: [],
})

test('compare: a finding that only moved is not new; one more on the same file is, and so are new type errors', () => {
  const before = reportOf([finding('a as B', 3), finding('c as D', 9)])
  const moved = reportOf([finding('c as D', 4)])
  const added = reportOf([finding('c as D', 9), finding('a as B', 3), finding('e as F', 12)])
  const broke = reportOf([], 2)

  expect(hasRegression(diffReports(before, moved))).toBe(false)
  expect(diffText(diffReports(before, moved))).toBe(
    'issue 2 → 1 · warn 0 → 0 · type errors 0 → 0',
  )
  expect(diffReports(before, added).added.map((entry) => entry.code)).toEqual(['e as F'])
  expect(hasRegression(diffReports(before, broke))).toBe(true)
  expect(exitCodeOf(before, 'issue')).toBe(1)
  expect(exitCodeOf(before, 'none')).toBe(0)
})

const LOOSE = { strict: false, noUncheckedIndexedAccess: true }

test.each(TYPESCRIPTS)(
  'two tsconfig files in one folder are both measured, as in a Vite project (TypeScript $name)',
  ({ dir: typescript }) => {
    const dir = project(
      { 'src/a.ts': 'export const a: number = null\n', 'node/b.ts': 'export const b = 1\n' },
      { compilerOptions: LOOSE },
    )
    const text = readFileSync(join(dir, 'tsconfig.json'), 'utf8')

    for (const [name, folder] of [
      ['app', 'src'],
      ['node', 'node'],
    ]) {
      writeFileSync(
        join(dir, `tsconfig.${String(name)}.json`),
        text.replace('"include":["src"]', `"include":["${String(folder)}"]`),
      )
    }

    writeFileSync(
      join(dir, 'tsconfig.json'),
      JSON.stringify({
        files: [],
        references: [{ path: './tsconfig.app.json' }, { path: './tsconfig.node.json' }],
      }),
    )

    const cost = flagsOf(dir, typescript).flags.find(
      (entry) => entry.flag === 'strictNullChecks',
    )

    expect(cost?.errors).toBe(1)
    expect(readdirSync(dir).filter((name) => name.includes('nelcota'))).toEqual([])
  },
  TIMEOUT,
)

test.each(TYPESCRIPTS)(
  'a tsconfig that says nothing about strict has it on from TypeScript 6 (TypeScript $name)',
  ({ dir: typescript }) => {
    const dir = project(
      { 'src/a.ts': 'export const a = 1\n' },
      { compilerOptions: { strict: undefined } },
    )

    expect(summaryOf(audit(dir, typescript))).toEqual([])
  },
  TIMEOUT,
)

test('nothing to read is an error, never a clean project', () => {
  const dir = project({ 'src/read-me.txt': 'no code here' })

  const auditHere = (...args: string[]) =>
    spawnSync(
      'node',
      [
        CLI,
        'audit',
        dir,
        '--typescript',
        TYPESCRIPTS[0].dir,
        '--out',
        join(dir, 'out'),
        ...args,
      ],
      { encoding: 'utf8' },
    )

  expect(auditHere().stderr).toContain('holds no TypeScript file')

  writeFileSync(join(dir, 'src', 'a.ts'), 'export const a = 1\n')

  expect(auditHere('--scope', join(dir, 'src', 'typo')).stderr).toContain(
    'no TypeScript file under',
  )
  expect(auditHere().status).toBe(0)
})

test('a reference to a project that is gone is named', () => {
  const dir = project({ 'src/a.ts': 'export {}\n' })

  writeFileSync(
    join(dir, 'tsconfig.json'),
    JSON.stringify({ files: [], references: [{ path: './gone' }] }),
  )

  const configs = projectConfigs(join(dir, 'tsconfig.json'))

  expect(configs.ok ? '' : configs.error).toContain('which does not exist')
})
