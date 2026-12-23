import type { Hunk } from './repository.ts'
import { type Group, type Line, type Place, placeAt } from './search.ts'
import { escapeForRegExp, insideOf, isCode, oncePer, partsOf, plain, tokensOf, wholeWord } from './text.ts'

type Term = { text: string; hunk: Hunk }

const DECLARED = /(?:\b(?:const|let|var|function|class|type|interface|enum|def|fn|func|struct)\s+)([\p{L}_$][\p{L}\p{N}_$]*)|(?:^\s*(?:readonly\s+)?|[{,;(]\s*)["']?([\p{L}_$][\p{L}\p{N}_$]*)["']?\??:(?!:)|\.([\p{L}_$][\p{L}\p{N}_$]*)\b(?!\s*\()/gu
const MAX_WORDS = 4
const EXTENSION = /^\.?(?:json|csv|txt|md|xml|ya?ml|html|css|pdf|png|jpe?g|webp|[cm]?[jt]sx?|py|go|rb|php|sql|utf-?8)$/i

// A local variable is used in its own file only: its name says nothing anywhere else, the fields on its line do.
const LOCAL = /^\s*(?:const|let|var)\s/

const declaredIn = (lines: string[]) =>
  lines.flatMap((line) => [...line.matchAll(DECLARED)].flatMap((match) => (LOCAL.test(line) ? undefined : match[1]) ?? match[2] ?? match[3] ?? []))

// A name, a code or a short label. A whole sentence is searched by nobody.
const isTitle = (text: string) => {
  const words = text.trim().split(/\s+/)

  return text.trim().length >= 2 && words.length <= MAX_WORDS && /[\p{L}\p{N}]/u.test(text)
}

const textsIn = (lines: string[]) =>
  lines
    .filter(isCode)
    .flatMap((line) => tokensOf(line).filter((token) => token.kind === 'string').map(insideOf))
    .filter((text) => isTitle(text) && !/^\.{1,2}\//.test(text) && !EXTENSION.test(text))

const wordsIn = (lines: string[]) => new Set(lines.flatMap((line) => tokensOf(line).map(insideOf)))

// The names and texts a change took away. When a line only went, what its own file still uses did not go.
const goneFrom = (hunk: Hunk, added: ReadonlySet<string>, lines: Line[]): Term[] => {
  const isDelete = hunk.added.length === 0
  const before = declaredIn(hunk.removed)

  // A name is replaced by another. One that is only not used here any more did not change.
  const isRename = declaredIn(hunk.added).some((name) => !before.includes(name))
  const names = isRename ? before.filter((name) => name.length >= 4) : []

  const stays = (text: string) =>
    isDelete && lines.some((line) => line.file === hunk.file && wholeWord(text).test(line.text))

  return [...new Set([...names, ...textsIn(hunk.removed)])]
    .filter((text) => !added.has(text) && !/^\d+$/.test(text) && !stays(text))
    .map((text) => ({ text, hunk }))
}

const digitsOf = (text: string) => text.replaceAll(/\D/g, '')

const digitsOfLine = oncePer((line: Line) => digitsOf(line.text))

// `${step}At` and 'created' + 'At' build createdAt; `v${n}` builds v2.
const builtPattern = (term: string) => {
  const numbered = /^([\p{L}_-]+)\d+$/u.exec(term)?.[1]

  if (numbered !== undefined) return new RegExp(String.raw`["'\x60]${escapeForRegExp(numbered)}(?:\$?\{|["']\s*[+.]|%[ds])`, 'u')

  const [, last] = /[\p{Ll}\p{N}_-](\p{Lu}\p{Ll}+|[_-]\p{L}+)$/u.exec(term) ?? []

  if (last === undefined) return null

  return new RegExp(String.raw`\}${escapeForRegExp(last)}(?![\p{L}])|[+.]\s*["']${escapeForRegExp(last)}["']`, 'u')
}

type Look = { why: string; score: number; matches: (line: Line) => boolean }

const CAPITALS = /(?<![\p{L}\p{N}_])\p{Lu}{3,5}(?![\p{L}\p{N}_])/gu

const looksFor = (term: string): Look[] => {
  const parts = partsOf(term)
  const exact = wholeWord(term)
  const built = builtPattern(term)
  const digits = digitsOf(term)
  const joined = parts.join('')
  const otherCase = parts.length === 0 ? null : new RegExp(parts.map(escapeForRegExp).join(String.raw`[\s_./-]*`), 'u')
  const start = parts[0] ?? ''

  return [
    { why: 'the same text', score: 6, matches: (line) => line.text.includes(term) && exact.test(line.text) },
    { why: 'may be built from pieces here', score: 5, matches: (line) => built?.test(line.text) ?? false },
    { why: 'the same digits', score: 5, matches: (line) => digits.length >= 8 && digitsOfLine(line).includes(digits) },
    { why: 'inside another word, or in another case', score: 4, matches: (line) => joined.length >= 5 && line.plain.includes(start) && (otherCase?.test(line.plain) ?? false) },
    { why: `a short form of ${term}?`, score: 3, matches: (line) => parts.length <= 2 && start.length >= 5 && hasShortForm(line, start) },
  ]
}

// /^(owner|man)/ reaches "manager" without saying it, and so does the key MAN.
const shortPieces = oncePer((line: Line) =>
  [
    ...tokensOf(line.text)
      .filter((token) => token.kind === 'string' || token.kind === 'regex')
      .flatMap((token) => plain(insideOf(token)).split(/[^\p{L}\p{N}]+/u)),
    ...[...line.text.matchAll(CAPITALS)].map((match) => plain(match[0])),
  ].filter((piece) => piece.length >= 3),
)

const hasShortForm = (line: Line, word: string) => shortPieces(line).some((piece) => piece.length < word.length && word.startsWith(piece))

const placesOf = ({ text }: Term, lines: Line[]): Place[] => {
  const looks = looksFor(text)

  return lines.flatMap((line) => {
    const found = looks.find((look) => look.matches(line))

    if (found === undefined) return []

    return placeAt(line, { ...found, at: line.text.indexOf(text) })
  })
}

export const nameGroups = (hunks: Hunk[], lines: Line[]): Group[] => {
  const added = wordsIn(hunks.flatMap((hunk) => hunk.added))
  const terms = new Map(hunks.flatMap((hunk) => goneFrom(hunk, added, lines)).map((term) => [term.text, term]))

  return [...terms.values()].map((term) => ({
    title: `"${term.text}" is gone from ${term.hunk.file}:${term.hunk.line}. Still here`,
    places: placesOf(term, lines),
  }))
}
