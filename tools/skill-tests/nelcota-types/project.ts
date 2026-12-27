// Small TypeScript projects on disk, audited with each TypeScript the skill supports: the native API (7) and the
// classic one (6, installed as @typescript/typescript6).

import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import type { FlagsReport } from '#skills/nelcota-types/scripts/cli/flags.ts'
import { isReport, type Report } from '#skills/nelcota-types/scripts/cli/report.ts'

const ROOT = fileURLToPath(new URL('../../../', import.meta.url))

export const TYPESCRIPTS = [
  { name: 'native', dir: join(ROOT, 'node_modules', 'typescript') },
  { name: 'classic', dir: join(ROOT, 'node_modules', '@typescript', 'typescript6') },
] as const

export const SKILL = join(ROOT, 'skills', 'nelcota-types')

const CLI = join(SKILL, 'scripts', 'types.ts')

const COMPILER_OPTIONS = {
  target: 'ES2023',
  lib: ['ES2023', 'DOM'],
  module: 'ESNext',
  moduleResolution: 'Bundler',
  allowImportingTsExtensions: true,
  strict: true,
  noUncheckedIndexedAccess: true,
  noEmit: true,
  types: [],
}

export type ProjectOptions = {
  compilerOptions?: Record<string, unknown>
  packageJson?: Record<string, unknown>
}

export const writeProject = (files: Record<string, string>, options: ProjectOptions = {}) => {
  const dir = mkdtempSync(join(tmpdir(), 'types-'))
  const tsconfig = {
    compilerOptions: { ...COMPILER_OPTIONS, ...options.compilerOptions },
    include: ['src'],
  }

  writeFileSync(join(dir, 'tsconfig.json'), JSON.stringify(tsconfig))
  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify(options.packageJson ?? { name: 'sample', private: true }),
  )

  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), text)
  }

  return dir
}

// The audit runs as the user runs it: the command on Node. TypeScript 7's sync API reads Node's own pipe
// handles (stdout._handle.fd) outside Windows, which Bun does not have.
const runCommand = (
  command: 'audit' | 'flags',
  dir: string,
  typescript: string,
  args: string[],
): unknown => {
  const result = spawnSync(
    'node',
    [
      CLI,
      command,
      '.',
      '--typescript',
      typescript,
      '--out',
      mkdtempSync(join(tmpdir(), 'types-out-')),
      '--format',
      'json',
      ...args,
    ],
    { cwd: dir, encoding: 'utf8' },
  )

  if (result.status !== 0 && result.status !== 1) {
    throw new Error(`${command} exited ${String(result.status)}: ${result.stderr}`)
  }

  const parsed: unknown = JSON.parse(result.stdout)

  return parsed
}

const isFlagsReport = (value: unknown): value is FlagsReport =>
  typeof value === 'object' &&
  value !== null &&
  typeof Reflect.get(value, 'baseline') === 'number' &&
  Array.isArray(Reflect.get(value, 'flags'))

export const audit = (dir: string, typescript: string, args: string[] = []): Report => {
  const report = runCommand('audit', dir, typescript, args)

  if (!isReport(report)) throw new Error('audit printed no report')

  return report
}

export const flagsOf = (dir: string, typescript: string): FlagsReport => {
  const report = runCommand('flags', dir, typescript, [])

  if (!isFlagsReport(report)) throw new Error('flags printed no report')

  return report
}

// What a test compares: rule and place, the same whichever API produced them.
export const summaryOf = (report: Report) =>
  report.findings.map((finding) => `${finding.rule} ${finding.file}:${String(finding.line)}`)
