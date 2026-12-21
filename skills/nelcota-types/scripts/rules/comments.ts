// Comments that switch the checker off: @ts-ignore and @ts-nocheck hide errors; a bare @ts-expect-error hides why.
// Strings, template literals and regex literals are skipped so text that looks like a comment is never reported.

import { draft, type Draft } from './context.ts'

type CommentSpan = { start: number; text: string; isBlock: boolean }
type ScanState = { index: number; expectRegex: boolean; templateBraces: number[]; comments: CommentSpan[] }

const LINE_IGNORE = /^\/\/\s*@ts-(ignore|nocheck)\b/
const BLOCK_IGNORE = /^\/\*+\s*@ts-(ignore|nocheck)\b/
const LINE_BARE_EXPECT = /^\/\/\s*@ts-expect-error[ \t\r]*$/
const BLOCK_BARE_EXPECT = /^\/\*+\s*@ts-expect-error\s*\*\/$/

const REGEX_KEYWORDS = new Set([
  'await',
  'case',
  'default',
  'delete',
  'do',
  'else',
  'export',
  'in',
  'instanceof',
  'new',
  'of',
  'return',
  'throw',
  'typeof',
  'void',
  'yield',
])

const REGEX_PRECEDERS = new Set(['(', '[', '{', ',', ';', ':', '=', '?', '!', '&', '|', '^', '~', '+', '-', '*', '/', '%', '<', '>'])

const isWordChar = (ch: string) => /[\w$]/.test(ch)

const readQuoted = (text: string, start: number, quote: string) => {
  for (let index = start + 1; index < text.length; index += 1) {
    const ch = text[index] ?? ''

    if (ch === '\\') {
      index += 1

      continue
    }

    if (ch === quote || ch === '\n') return index + 1
  }

  return text.length
}

const isRegexEnd = (ch: string, inClass: boolean) => ch === '\n' || (ch === '/' && !inClass)

const readRegex = (text: string, start: number) => {
  let inClass = false

  for (let index = start + 1; index < text.length; index += 1) {
    const ch = text[index] ?? ''

    if (ch === '\\') {
      index += 1

      continue
    }

    if (isRegexEnd(ch, inClass)) return index + 1

    if (ch === '[') inClass = true

    if (ch === ']') inClass = false
  }

  return text.length
}

const advanceTemplate = (text: string, state: ScanState, start: number) => {
  for (let index = start; index < text.length; index += 1) {
    const ch = text[index] ?? ''

    if (ch === '\\') {
      index += 1

      continue
    }

    if (ch === '`') {
      state.index = index + 1
      state.expectRegex = false

      return
    }

    if (ch === '$' && text[index + 1] === '{') {
      state.templateBraces.push(0)
      state.index = index + 2
      state.expectRegex = true

      return
    }
  }

  state.index = text.length
}

const stepSlash = (text: string, state: ScanState) => {
  const next = text[state.index + 1] ?? ''

  if (next === '/') {
    const end = text.indexOf('\n', state.index + 2)
    const stop = end === -1 ? text.length : end

    state.comments.push({ start: state.index, text: text.slice(state.index, stop), isBlock: false })
    state.index = stop

    return
  }

  if (next === '*') {
    const end = text.indexOf('*/', state.index + 2)
    const stop = end === -1 ? text.length : end + 2

    state.comments.push({ start: state.index, text: text.slice(state.index, stop), isBlock: true })
    state.index = stop

    return
  }

  if (state.expectRegex) {
    state.index = readRegex(text, state.index)
    state.expectRegex = false

    return
  }

  state.index += 1
  state.expectRegex = true
}

const stepBrace = (text: string, state: ScanState, ch: string) => {
  const last = state.templateBraces.length - 1

  if (ch === '{') {
    if (last >= 0) state.templateBraces[last] = (state.templateBraces[last] ?? 0) + 1

    state.index += 1
    state.expectRegex = true

    return
  }

  if (last >= 0 && state.templateBraces[last] === 0) {
    state.templateBraces.pop()
    advanceTemplate(text, state, state.index + 1)

    return
  }

  if (last >= 0) state.templateBraces[last] = (state.templateBraces[last] ?? 1) - 1

  state.index += 1
  state.expectRegex = false
}

const stepWord = (text: string, state: ScanState) => {
  let end = state.index + 1

  while (end < text.length && isWordChar(text[end] ?? '')) end += 1

  state.expectRegex = REGEX_KEYWORDS.has(text.slice(state.index, end))
  state.index = end
}

const stepDelimiter = (text: string, state: ScanState, ch: string) => {
  if (ch === "'" || ch === '"') {
    state.index = readQuoted(text, state.index, ch)
    state.expectRegex = false

    return true
  }

  if (ch === '`') {
    advanceTemplate(text, state, state.index + 1)

    return true
  }

  if (ch === '/') {
    stepSlash(text, state)

    return true
  }

  if (ch === '{' || ch === '}') {
    stepBrace(text, state, ch)

    return true
  }

  return false
}

const stepToken = (text: string, state: ScanState) => {
  const ch = text[state.index] ?? ''

  if (/\s/.test(ch)) {
    state.index += 1

    return
  }

  if (stepDelimiter(text, state, ch)) return

  if (isWordChar(ch)) {
    stepWord(text, state)

    return
  }

  state.expectRegex = REGEX_PRECEDERS.has(ch)
  state.index += 1
}

const draftOf = (span: CommentSpan): Draft | null => {
  const ignored = (span.isBlock ? BLOCK_IGNORE : LINE_IGNORE).exec(span.text)

  if (ignored !== null) {
    return draft('ts-ignore', span.start, `\`@ts-${ignored[1] ?? 'ignore'}\` hides whatever error is here now, and any added later`)
  }

  const bare = span.isBlock ? BLOCK_BARE_EXPECT : LINE_BARE_EXPECT

  if (bare.test(span.text)) {
    return draft('bare-expect-error', span.start, '`@ts-expect-error` with no reason: nobody can tell which error it expects, or whether it is still wanted')
  }

  return null
}

export const scanComments = (text: string): Draft[] => {
  const state: ScanState = { index: 0, expectRegex: true, templateBraces: [], comments: [] }

  while (state.index < text.length) stepToken(text, state)

  return state.comments.flatMap((span) => draftOf(span) ?? [])
}
