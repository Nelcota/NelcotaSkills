// What to audit, resolved from the arguments: the tsconfig files, the project's TypeScript and its schema libraries.

import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

import { findTypeScript, type TypeScriptPackage } from '../engine/load.ts'
import { toPosix } from '../engine/shared.ts'
import { projectConfigs } from '../engine/tsconfig.ts'
import { fail, isRecord, ok, type Result } from '../kit/result.ts'
import type { FailOn, Flags } from './args.ts'

export type Plan = {
  cwd: string
  tsconfig: string
  configs: string[]
  typescript: TypeScriptPackage
  // Absolute paths with forward slashes; empty means the whole project.
  scope: string[]
  tests: boolean
  out: string
  failOn: FailOn
  format: 'json' | 'text'
  // Names in the project's package.json, to pick the fix's schema library.
  dependencies: string[]
}

const tsconfigOf = (target: string, flag: string | null, cwd: string) => {
  if (flag !== null) return resolve(cwd, flag)


  const path = resolve(cwd, target)
  const isFolder = existsSync(path) && statSync(path).isDirectory()

  return isFolder ? join(path, 'tsconfig.json') : path
}

const readDependencies = (file: string) => {
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))

    if (!isRecord(parsed)) return []


    return ['dependencies', 'devDependencies', 'peerDependencies'].flatMap((field) => {
      const entries = parsed[field]

      return isRecord(entries) ? Object.keys(entries) : []
    })
  } catch {
    return []
  }
}

// The nearest package.json at or above the project folder.
export const dependenciesFrom = (folder: string): string[] => {
  const file = join(folder, 'package.json')

  if (existsSync(file)) return readDependencies(file)


  const parent = dirname(folder)

  return parent === folder ? [] : dependenciesFrom(parent)
}

export const resolvePlan = (positional: string[], flags: Flags, cwd: string): Result<Plan> => {
  if (positional.length > 1) return fail(`one project at a time, got ${positional.join(', ')}`)


  const tsconfig = tsconfigOf(positional[0] ?? '.', flags.tsconfig, cwd)
  const configs = projectConfigs(tsconfig)

  if (!configs.ok) return fail(configs.error)


  const projectDir = dirname(tsconfig)
  const typescript = findTypeScript(projectDir, flags.typescript === null ? null : resolve(cwd, flags.typescript))

  if (!typescript.ok) return fail(typescript.error)


  return ok({
    cwd,
    tsconfig,
    configs: configs.value,
    typescript: typescript.value,
    scope: flags.scope.map((path) => toPosix(resolve(cwd, path))),
    tests: flags.tests,
    out: resolve(cwd, flags.out),
    failOn: flags.failOn ?? 'none',
    format: flags.format,
    dependencies: dependenciesFrom(projectDir),
  })
}
