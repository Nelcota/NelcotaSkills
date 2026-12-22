// Which tsconfig files to open: the one given, and the projects a solution-style tsconfig only references.

import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

import { fail, isRecord, ok, type Result } from '../kit/result.ts'

// tsconfig is JSON with comments, trailing commas and an optional UTF-8 BOM. Strings are copied as they are, so a "//" inside one stays.
export const stripJsonc = (source: string) => {
  const withoutBom = source.replace(/^\uFEFF/, '')
  const pattern = /("(?:[^"\\]|\\.)*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g
  const withoutComments = withoutBom.replace(pattern, (_match, text: string | undefined) => text ?? '')

  return withoutComments.replace(/("(?:[^"\\]|\\.)*")|,(\s*[}\]])/g, (match, text: string | undefined, close: string | undefined) => text ?? close ?? match)
}

const readJson = (path: string): Result<Record<string, unknown>> => {
  try {
    const text = stripJsonc(readFileSync(path, 'utf8'))
    // tsc reads an empty tsconfig as one with every default.
    const parsed: unknown = text.trim() === '' ? {} : JSON.parse(text)

    return isRecord(parsed) ? ok(parsed) : fail(`${path} is not a JSON object`)
  } catch {
    return fail(`cannot read ${path} as JSON`)
  }
}

// A reference names a tsconfig file or the folder that holds one.
const referencePath = (base: string, entry: unknown) => {
  if (!isRecord(entry) || typeof entry['path'] !== 'string') return null


  const target = resolve(dirname(base), entry['path'])
  const isFolder = existsSync(target) && statSync(target).isDirectory()

  return isFolder ? resolve(target, 'tsconfig.json') : target
}

const referencesOf = (path: string, config: Record<string, unknown>) => {
  const entries = config['references']

  if (!Array.isArray(entries)) return []


  return entries.flatMap((entry: unknown) => referencePath(path, entry) ?? [])
}

// files: [] (or include: []) with references is a solution: it holds no file itself.
const isSolution = (config: Record<string, unknown>) => {
  const files = config['files']
  const include = config['include']

  const isEmpty = (value: unknown) => Array.isArray(value) && value.length === 0

  return isEmpty(files) || (isEmpty(include) && files === undefined)
}

const expand = (path: string, seen: Set<string>): Result<string[]> => {
  if (seen.has(path)) return ok([])

  seen.add(path)

  const config = readJson(path)

  if (!config.ok) return fail(config.error)


  const own = isSolution(config.value) ? [] : [path]
  const nested: string[] = []

  for (const reference of referencesOf(path, config.value)) {
    if (!existsSync(reference)) return fail(`${path} references ${reference}, which does not exist`)

    const found = expand(reference, seen)

    if (!found.ok) return found

    nested.push(...found.value)
  }

  return ok([...own, ...nested])
}

// The tsconfig files to load, in order; a solution-style one is replaced by the projects it references.
export const projectConfigs = (tsconfig: string): Result<string[]> => {
  if (!existsSync(tsconfig)) return fail(`no tsconfig at ${tsconfig}`)


  const configs = expand(resolve(tsconfig), new Set())

  if (!configs.ok) return configs

  if (configs.value.length === 0) return fail(`${tsconfig} holds no files and references no project`)


  return configs
}
