import type { Hunk, Repository } from './repository.ts'
import { oncePer, partsOf, plain } from './text.ts'

export type Place = { file: string; line: number; text: string; why: string; score: number }
type Found = { why: string; score: number; at?: number | undefined }
export type Group = { title: string; places: Place[] }

export type Line = { file: string; line: number; text: string; plain: string }

const GENERAL_WORDS = new Set(
  'export const return function import from type null true false string number boolean this class async await default public private static void interface readonly test assert equal deep expect describe src lib app index main json data dados node strict'.split(
    ' ',
  ),
)

// Every line the diff did not touch.
export const untouchedLines = ({ files, hunks }: Repository): Line[] => {
  const touched = new Set(hunks.flatMap((hunk) => hunk.added.map((_, index) => `${hunk.file}:${hunk.line + index}`)))

  return files.flatMap((file) =>
    file.lines.flatMap((text, index) => {
      if (text.trim() === '' || touched.has(`${file.path}:${index + 1}`)) return []

      return { file: file.path, line: index + 1, text, plain: plain(text) }
    }),
  )
}

// Which lines hold each word, to ask about many words without reading every line again.
export const linesByWord = oncePer((lines: Line[]) => {
  const byWord = new Map<string, Line[]>()

  for (const line of lines) {
    for (const word of new Set(line.text.match(/[\p{L}\p{N}_$]+/gu))) {
      const known = byWord.get(word)

      if (known !== undefined) known.push(line)

      if (known === undefined) byWord.set(word, [line])
    }
  }

  return byWord
})

const longWords = (text: string) => partsOf(text).filter((word) => word.length >= 4 && !GENERAL_WORDS.has(word) && !/^\d+$/.test(word))

// The words that say what a change is about: its lines and its file's name.
export const subjectOf = (hunk: Hunk) => new Set(longWords([...hunk.removed, ...hunk.added, hunk.file].join(' ')))

const folderOf = (file: string) => file.split('/').slice(0, -1).join('/')

const wordsOfLine = oncePer((line: Line) => longWords(line.text))
const wordsOfFile = oncePer((line: Line) => longWords(line.file))

// 2 when the line itself talks about the same thing, 1 when only its file or folder does.
export const closeness = (hunk: Hunk, subject: ReadonlySet<string>, line: Line) => {
  if (wordsOfLine(line).some((word) => subject.has(word))) return 2

  if (folderOf(line.file) !== '' && folderOf(line.file) === folderOf(hunk.file)) return 1

  if (wordsOfFile(line).some((word) => subject.has(word))) return 1

  return 0
}

const SHOWN = 130
export const TEST_FILE = /(?:^|\/)(?:tests?|__tests__|specs?)\/|[._-](?:test|spec)\.\w+$/

// The part of a long line around what was found.
const excerpt = (text: string, at: number) => {
  if (text.trim().length <= SHOWN) return text.trim()

  const start = Math.max(0, Math.min(at - SHOWN / 3, text.length - SHOWN))

  return `${start > 0 ? '…' : ''}${text.slice(start, start + SHOWN).trim()}${start + SHOWN < text.length ? '…' : ''}`
}

// Tests come after the code of the same likeness: they fail on their own.
export const placeAt = (line: Line, { why, score, at = 0 }: Found): Place => ({
  file: line.file,
  line: line.line,
  text: excerpt(line.text, at),
  why,
  score: score - (TEST_FILE.test(line.file) ? 1.5 : 0),
})
