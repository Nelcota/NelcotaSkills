import type { Hunk, Repository, SourceFile } from './repository.ts'
import { type Group, type Line, linesByWord, type Place, placeAt } from './search.ts'
import { insideOf, oncePer, tokensOf, wholeWord } from './text.ts'

const NEAR = 4
const WINDOW = 6
// A name, or an hour such as 18:00.
const MEMBER = /^(?:[\p{L}_][\p{L}\p{N}_-]*|\d{1,2}:\d{2})$/u
const KEY = /(?:^\s*|[{,]\s*)["']?([\p{L}_][\p{L}\p{N}_-]*)["']?\s*:(?!:)/gu

const PROSE = /\.(?:md|mdx|txt|rst|adoc)$/

const onlyNames = (found: string[]) => [...new Set(found)].filter((text) => text.length >= 2 && MEMBER.test(text))

const textsIn = (lines: string[]) =>
  onlyNames(lines.flatMap((line) => tokensOf(line).filter((token, index, all) => token.kind === 'string' && all[index + 1]?.text !== ':').map(insideOf)))

const keysIn = (lines: string[]) => onlyNames(lines.flatMap((line) => [...line.matchAll(KEY)].flatMap((match) => match[1] ?? [])))

const membersIn = (lines: string[]) => [...new Set([...textsIn(lines), ...keysIn(lines)])]

const linesAround = (file: SourceFile, hunk: Hunk) => file.lines.slice(Math.max(0, hunk.line - 1 - NEAR), hunk.line - 1 + hunk.added.length + NEAR)

// The lines next to a change that were there before it.
const linesBeside = (file: SourceFile, hunk: Hunk, untouched: Map<string, Line>) =>
  file.lines.filter((_, index) => index + 1 >= hunk.line - NEAR && index + 1 < hunk.line + hunk.added.length + NEAR && untouched.has(`${file.path}:${index + 1}`))

const textOf = oncePer((file: SourceFile) => file.lines.join('\n'))

const countIn = (text: string, members: string[]) => members.filter((member) => text.includes(member) && wholeWord(member).test(text)).length

// The first line of each block of a file that names two or more siblings and not the new one.
const blocksWithout = (file: SourceFile, siblings: string[], fresh: string, untouched: Map<string, Line>): Place[] => {
  const places: Place[] = []
  let index = 0

  if (countIn(textOf(file), siblings) < 2) return places

  while (index < file.lines.length) {
    const line = untouched.get(`${file.path}:${index + 1}`)
    const block = file.lines.slice(index, index + WINDOW).join('\n')
    const named = countIn(block, siblings)
    const isList = line !== undefined && countIn(line.text, siblings) > 0 && named >= 2

    if (isList && !wholeWord(fresh).test(block)) places.push(placeAt(line, { why: 'lists the others', score: named }))

    index += isList ? WINDOW : 1
  }

  return places
}

// An option added to a list, a union or a map: where else are its siblings listed?
export const memberGroups = ({ files, hunks }: Repository, lines: Line[]): Group[] => {
  const untouched = new Map(lines.map((line) => [`${line.file}:${line.line}`, line]))
  const before = new Set(membersIn(hunks.flatMap((hunk) => hunk.removed)))
  const seen = new Set<string>()

  return hunks.flatMap((hunk) => {
    const file = files.find((one) => one.path === hunk.file)

    if (file === undefined || PROSE.test(hunk.file)) return []

    const around = linesAround(file, hunk)
    const texts = textsIn(around)
    const keys = keysIn(around)
    const beside = new Set(membersIn(linesBeside(file, hunk, untouched)))
    const fresh = membersIn(hunk.added).filter((member) => !before.has(member) && !beside.has(member) && !seen.has(member))

    return fresh.flatMap((member) => {
      const siblings = (texts.includes(member) ? texts : keys).filter((other) => other !== member && !fresh.includes(other))

      if (siblings.length < 2) return []

      seen.add(member)

      return {
        title: `"${member}" was added beside ${siblings.slice(0, 4).join(', ')} in ${hunk.file}:${hunk.line}. Lists of the same kind without it`,
        places: files.flatMap((one) => blocksWithout(one, siblings, member, untouched)),
      }
    })
  })
}

const DECIDES = String.raw`(?:[=!]==?|\bcase|\bin|\bis|includes\(|startsWith\(|\.has\()\s*`

const hasNewMember = (hunk: Hunk) => {
  const before = membersIn(hunk.removed)

  return !PROSE.test(hunk.file) && membersIn(hunk.added).some((member) => !before.includes(member))
}

// Code that decides by a name the changed line mentions: a menu, a filter, a permission.
export const decisionGroups = (hunks: Hunk[], lines: Line[]): Group[] => {
  const mentioned = new Set(hunks.filter(hasNewMember).flatMap((hunk) => membersIn([...hunk.added, ...hunk.removed])))

  return [...mentioned].map((member) => {
    const decides = new RegExp(String.raw`${DECIDES}["']${member}["']`, 'u')

    return {
      title: `The change mentions "${member}". Code that decides by it`,
      places: (linesByWord(lines).get(member) ?? []).filter((line) => decides.test(line.text)).map((line) => placeAt(line, { why: 'compares with it', score: 3, at: line.text.search(decides) })),
    }
  })
}
