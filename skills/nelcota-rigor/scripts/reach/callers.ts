import { type Block, type ChangedFile, changedFiles, onePerFile } from './blocks.ts'
import type { Repository, SourceFile } from './repository.ts'
import { type Group, type Line, linesByWord, placeAt, TEST_FILE } from './search.ts'
import { escapeForRegExp, isCode, wholeWord } from './text.ts'

const DATA_FILE = /([^/]+)\.(?:json|ya?ml|csv|toml|ini|xml)$/

// table = null, totals.set(id, 1): the code that reads table or totals receives something else.
const writes = (name: string) => new RegExp(String.raw`(?<![\p{L}\p{N}_$.])${escapeForRegExp(name)}(?:\s*=(?![=>])|\.(?:set|add|push|clear|delete)\()`, 'u')

const writtenBy = (blocks: Block[], changed: Block[]) =>
  blocks.filter((block) => block.name !== '' && !changed.includes(block) && changed.some((one) => writes(block.name).test(one.text)))

// What changed, then what in the same file is made with it: a helper nobody imports reaches others through these.
const affectedBy = (blocks: Block[], changed: Block[]) => {
  const names = new Set([...changed, ...writtenBy(blocks, changed)].map((block) => block.name))

  for (let size = -1; size !== names.size; ) {
    size = names.size

    for (const block of blocks) if (block.name !== '' && [...names].some((name) => wholeWord(name).test(block.text))) names.add(block.name)
  }

  return [...names]
}

const usersOf = (name: string, path: string, lines: Line[]) =>
  (linesByWord(lines).get(name) ?? []).filter((line) => line.file !== path && isCode(line.text))

// let table = null, const totals = new Map(): what lives outside the functions outlives each call.
const KEEPS = /^(?:export\s+)?(?:const|let|var)\s+\w+[^=]*=\s*(?:new\s+(?:Weak)?Map\b|new\s+Set(?:<[^>]*>)?\(\)|null\s*;?$|\{\}|\[\]|undefined\s*;?$)|\b(?:memo(?:ize)?|lru_?cache|useMemo)\b/im

const keepersIn = (files: SourceFile[]) => new Set(files.filter((file) => !TEST_FILE.test(file.path) && file.lines.some((line) => KEEPS.test(line))).map((file) => file.path))

const callersOf = ({ path, blocks, changed }: ChangedFile, files: SourceFile[], lines: Line[]): Group => {
  const direct = new Set(changed.map((block) => block.name))
  const keepers = keepersIn(files)

  const placeOf = (line: Line, name: string) => {
    const keeps = keepers.has(line.file)
    const score = (direct.has(name) ? 2 : 1) + (keeps ? 3 : 0)

    return placeAt(line, { why: keeps ? `uses ${name}, and this file keeps values in memory: can they be old?` : `uses ${name}`, score, at: line.text.indexOf(name) })
  }

  return {
    title: `${path} changed. Who uses it`,
    places: onePerFile(affectedBy(blocks, changed).flatMap((name) => usersOf(name, path, lines).map((line) => placeOf(line, name)))),
  }
}

// weightKg: readWeight(text). When readWeight changes, everyone who reads weightKg receives something else.
const flowsOf = ({ path, changed }: ChangedFile, files: SourceFile[], lines: Line[]): Group[] =>
  changed.flatMap(({ name }) => {
    const fills = new RegExp(String.raw`([\p{L}_][\p{L}\p{N}_]{3,})\s*[:=]\s*(?:await\s+)?${escapeForRegExp(name)}\(`, 'u')
    const calls = files.flatMap((file) => (file.path === path ? [] : file.lines.filter((line) => line.includes(name) && !/^\s*(?:const|let|var)\s/.test(line))))
    const filled = new Set(calls.flatMap((line) => fills.exec(line)?.[1] ?? []))

    return [...filled].map((field) => ({
      title: `${name} in ${path} changed and fills .${field}. Others that read or fill it`,
      places: onePerFile(usersOf(field, path, lines).map((line) => placeAt(line, { why: `has ${field}`, score: 2.5, at: line.text.indexOf(field) }))),
    }))
  })

// 'prices' or prices.json between quotes: the code that reads the file.
const readersOf = (path: string, lines: Line[]): Group => {
  const name = DATA_FILE.exec(path)?.[1] ?? path
  const reads = new RegExp(String.raw`["'\x60/]${escapeForRegExp(name)}(?:\.\w+)?["'\x60]`, 'u')

  return {
    title: `${path} changed. Who reads it`,
    places: lines
      .filter((line) => line.file !== path && line.text.includes(name) && reads.test(line.text))
      .map((line) => placeAt(line, { why: 'reads it', score: 2, at: line.text.indexOf(name) })),
  }
}

export const callerGroups = (repository: Repository, lines: Line[]): Group[] =>
  changedFiles(repository).flatMap((one) => {
    if (one.file === undefined || DATA_FILE.test(one.path)) return readersOf(one.path, lines)

    return [...flowsOf(one, repository.files, lines), callersOf(one, repository.files, lines)]
  })
