import type { Hunk, Repository, SourceFile } from './repository.ts'
import type { Place } from './search.ts'
import { isCode } from './text.ts'

const DECLARATION = /\b(?:const|let|function|class|def|fn|func)\s+([\p{L}_$][\p{L}\p{N}_$]*)/u
const TYPE = /^(?:export\s+)?(?:declare\s+)?(?:type|interface)\s/

export type Block = { name: string; text: string; start: number }

// The name a line at the margin declares. A type has none: it ends what came before it.
const startOf = (line: string) => {
  if (/^\s/.test(line)) return null

  if (TYPE.test(line)) return ''

  return DECLARATION.exec(line)?.[1] ?? null
}

// The declarations that start at the margin, each with the lines up to the next one.
export const blocksOf = (file: SourceFile): Block[] => {
  const blocks: Block[] = []

  for (const [index, line] of file.lines.entries()) {
    const name = startOf(line)

    if (name !== null) blocks.push({ name, text: '', start: index + 1 })

    const block = blocks.at(-1)

    if (block !== undefined && block.name !== '' && isCode(line)) block.text += `${line}\n`
  }

  return blocks
}

const isInside = (blocks: Block[], index: number, hunk: Hunk) => {
  const start = blocks[index]?.start ?? 0
  const end = blocks[index + 1]?.start ?? Number.POSITIVE_INFINITY

  return hunk.line < end && hunk.line + Math.max(1, hunk.added.length) > start
}

export const changedBlocks = (blocks: Block[], hunks: Hunk[]) =>
  blocks.filter((block, index) => block.name !== '' && hunks.some((hunk) => isInside(blocks, index, hunk)))

export const groupedBy = <Item>(items: Item[], keyOf: (item: Item) => string) => {
  const groups = new Map<string, Item[]>()

  for (const item of items) groups.set(keyOf(item), [...(groups.get(keyOf(item)) ?? []), item])

  return [...groups]
}

export type ChangedFile = { path: string; file: SourceFile | undefined; blocks: Block[]; changed: Block[] }

export const changedFiles = ({ files, hunks }: Repository): ChangedFile[] =>
  groupedBy(hunks, (hunk) => hunk.file).map(([path, changes]) => {
    const file = files.find((one) => one.path === path)
    const blocks = file === undefined ? [] : blocksOf(file)

    return { path, file, blocks, changed: changedBlocks(blocks, changes) }
  })

// One place for each file: opening it shows the others.
export const onePerFile = (places: Place[]) =>
  groupedBy(places, (place) => place.file).flatMap(([, found]) => {
    const [first] = found.toSorted((a, b) => b.score - a.score)

    if (first === undefined) return []

    return { ...first, why: found.length > 1 ? `${first.why}, ${found.length} lines` : first.why }
  })
