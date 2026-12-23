import { type Block, blocksOf, type ChangedFile, changedFiles, onePerFile } from './blocks.ts'
import type { Repository, SourceFile } from './repository.ts'
import { type Group, type Line, linesByWord, placeAt, TEST_FILE } from './search.ts'
import { escapeForRegExp } from './text.ts'

// read('prices'), db.table("orders"), join(folder, 'backup.json'): the file, table or key a piece of code works on.
const WORKED_ON = /[\p{L}\p{N}_>]\((?:[^()[\]"']*,)?\s*(["'])([\p{L}_][\p{L}\p{N}_./:-]{3,})\1\s*[,)]/gu
const NOT_A_STORE = /^(?:utf-?8|[a-z]{2}-[A-Z]{2}|\.{0,2}\/.*)$/
const MAX_FILES = 8

const storesIn = (blocks: Block[]) =>
  [...new Set(blocks.flatMap((block) => [...block.text.matchAll(WORKED_ON)].flatMap((match) => match[2] ?? [])))].filter((name) => !NOT_A_STORE.test(name))

const storeGroup = (name: string, path: string, lines: Line[]): Group => {
  const quoted = new RegExp(String.raw`["'\x60/]${escapeForRegExp(name)}(?:\.\w+)?["'\x60]`, 'u')
  const word = /[\p{L}\p{N}_$]+/u.exec(name)?.[0] ?? name
  const places = onePerFile(
    (linesByWord(lines).get(word) ?? [])
      .filter((line) => line.file !== path && quoted.test(line.text))
      .map((line) => placeAt(line, { why: 'reads or writes it too', score: 3, at: line.text.search(quoted) })),
  )

  // A text that is everywhere is a word of the project, not a place where something is kept.
  return { title: `The changed code of ${path} works on "${name}". Others that do`, places: places.length > MAX_FILES ? [] : places }
}

const KEY = /(?:^\s*|[{,]\s*)([\p{L}_][\p{L}\p{N}_]*)\s*:(?!:)/gmu
const ENOUGH_KEYS = 4
const ENOUGH_SHARE = 0.6

const keysOf = (block: Block) => new Set([...block.text.matchAll(KEY)].flatMap((match) => match[1] ?? []))

const sharedWith = (keys: ReadonlySet<string>, block: Block) => {
  const others = keysOf(block)
  const shared = [...others].filter((key) => keys.has(key)).length

  return shared >= ENOUGH_KEYS && shared >= Math.min(keys.size, others.size) * ENOUGH_SHARE
}

const buildersIn = (file: SourceFile, keys: ReadonlySet<string>, lines: Line[]) => {
  const starts = new Set(blocksOf(file).filter((block) => sharedWith(keys, block)).map((block) => block.start))

  if (starts.size === 0) return []

  return lines.filter((line) => line.file === file.path && starts.has(line.line)).map((line) => placeAt(line, { why: 'fills the same fields', score: 3 }))
}

// A form and an import that fill the same record: a rule added to one is missing in the other.
const buildersOf = ({ path, changed }: ChangedFile, files: SourceFile[], lines: Line[]): Group[] =>
  changed.flatMap((block) => {
    const keys = keysOf(block)

    if (keys.size < ENOUGH_KEYS) return []

    const places = files.filter((file) => file.path !== path && !TEST_FILE.test(file.path)).flatMap((file) => buildersIn(file, keys, lines))

    return { title: `${block.name} in ${path} changed and fills a record. Others that fill the same one`, places: places.length > MAX_FILES ? [] : places }
  })

// Two pieces of code that never call each other still depend on each other through what they keep.
export const storeGroups = (repository: Repository, lines: Line[]): Group[] =>
  changedFiles(repository).flatMap((one) => [
    ...buildersOf(one, repository.files, lines),
    ...storesIn(one.changed).map((name) => storeGroup(name, one.path, lines)),
  ])
