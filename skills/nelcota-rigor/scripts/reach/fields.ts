import type { Hunk } from './repository.ts'
import { type Group, type Line, placeAt } from './search.ts'
import { escapeForRegExp, isCode, type Token, tokensOf } from './text.ts'

// The fields whose neighbours changed: a.code < b.code became Number(a.code) - Number(b.code).
const fieldsTreated = (hunk: Hunk) => {
  const before = neighboursOf(hunk.removed)
  const after = neighboursOf(hunk.added)

  return [...before].filter(([field, seen]) => after.has(field) && after.get(field) !== seen).map(([field]) => field)
}

// The pieces around a field: Number( … ) and a.code < are two ways of treating it.
const aroundField = (tokens: Token[], index: number) => {
  const isField = tokens[index]?.kind === 'word' && tokens[index - 1]?.text === '.' && tokens[index + 1]?.text !== '('

  if (!isField) return null

  return [-4, -3, 1, 2].map((step) => tokens[index + step]?.text ?? '').join(' ')
}

const neighboursOf = (lines: string[]) => {
  const fields = new Map<string, string>()

  for (const line of lines.filter(isCode)) {
    const tokens = tokensOf(line)

    for (const [index, token] of tokens.entries()) {
      const around = aroundField(tokens, index)

      if (around === null) continue

      fields.set(token.text, `${fields.get(token.text) ?? ''}|${around}`)
    }
  }

  return fields
}

// Lines that compare, cut or convert the field. Lines that only pass it on are left out.
const treats = (field: string) => {
  const name = `\\.${escapeForRegExp(field)}`

  return new RegExp(String.raw`${name}\s*(?:[<>]=?|[-+*/%]\s|\??\.\w+\()|[<>]=?\s*[\w.]*${name}\b|\b(?:new\s+)?[A-Z]\w*(?:\.\w+)?\([\w.]*${name}\b|\b(?:parse\w*|int|float|str)\([\w.]*${name}\b`, 'u')
}

// A field that the change reads in another way: who else still reads it the old way?
export const fieldGroups = (hunks: Hunk[], lines: Line[]): Group[] => {
  const fields = new Map(hunks.flatMap((hunk) => fieldsTreated(hunk).map((field): [string, Hunk] => [field, hunk])))

  return [...fields].map(([field, hunk]) => {
    const pattern = treats(field)

    return {
      title: `${hunk.file}:${hunk.line} now treats .${field} in another way. Others that compare, cut or convert it`,
      places: lines
        .filter((line) => isCode(line.text) && pattern.test(line.text))
        .map((line) => placeAt(line, { why: 'compares, cuts or converts it', score: 3, at: line.text.search(pattern) })),
    }
  })
}
