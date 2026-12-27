// The project's own TypeScript, found the way its tsc is: from the project folder up. Its version picks the API.

import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'

import { fail, firstLine, isRecord, ok, type Result } from '../kit/result.ts'
import { openClassic } from './classic.ts'
import type { AstNode, Engine, EngineUser } from './engine.types.ts'
import { openNative } from './native.ts'

export type TypeScriptPackage = { dir: string; version: string; major: number }

const MIN_MAJOR = 5
const NATIVE_MAJOR = 7
// The second is TypeScript 6 as Microsoft publishes it to sit beside 7, often installed under the name `typescript`.
const PACKAGE_NAMES: readonly unknown[] = ['typescript', '@typescript/typescript6']

const readPackage = (dir: string): Result<TypeScriptPackage> => {
  try {
    const parsed: unknown = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8').replace(/^\uFEFF/, ''))

    const version = isRecord(parsed) && PACKAGE_NAMES.includes(parsed['name']) ? parsed['version'] : null

    if (typeof version !== 'string') return fail(`${dir} is not a typescript package`)


    return ok({ dir, version, major: Number.parseInt(version, 10) })
  } catch {
    return fail(`no typescript package at ${dir}`)
  }
}

const resolveFrom = (projectDir: string): Result<string> => {
  try {
    const require = createRequire(join(projectDir, 'noop.js'))

    return ok(dirname(require.resolve('typescript/package.json')))
  } catch {
    return fail(`TypeScript is not installed for ${projectDir}: install it in the project (it is what its tsc uses), or pass --typescript <folder of the typescript package>`)
  }
}

export const findTypeScript = (projectDir: string, override: string | null): Result<TypeScriptPackage> => {
  const dir = override === null ? resolveFrom(projectDir) : ok(resolve(override))

  if (!dir.ok) return fail(dir.error)


  const found = readPackage(dir.value)

  if (!found.ok) return found

  if (Number.isNaN(found.value.major) || found.value.major < MIN_MAJOR) return fail(`TypeScript ${found.value.version} is too old: the audit needs 5.0 or later`)


  return found
}

const run = async <N extends AstNode, T>(opened: Result<Engine<N>>, consume: EngineUser<T>): Promise<Result<T>> => {
  if (!opened.ok) return fail(opened.error)


  try {
    return ok(await consume(opened.value))
  } finally {
    opened.value.close()
  }
}

// Opens the project with the API its TypeScript has, hands the engine to `consume`, and closes it after, even on a throw.
export const withEngine = async <T>(typescript: TypeScriptPackage, configs: string[], consume: EngineUser<T>): Promise<Result<T>> => {
  try {
    if (typescript.major >= NATIVE_MAJOR) return await run(await openNative(typescript, configs), consume)


    return await run(await openClassic(typescript, configs), consume)
  } catch (error: unknown) {
    return fail(`TypeScript ${typescript.version} failed on the project: ${firstLine(error)}`)
  }
}
