import {
  defineLanguage,
  type HighlightDecoration,
  type TokenizerContext,
  type TokenRange,
} from '@tanstack/highlight/core'

/** A line that starts at the margin names the file below it: `src/api/http.ts`. */
const FILE_LINE = /^[^\s+-]/
const FILE_EXTENSION = /\.(\w+)$/
/** ` ...` stands for lines left out of the diff. */
const SKIPPED_LINES = /^\s*\.{3}$/

type FileSection = {
  start: number
  lines: string[]
}

/** Splits a diff at each line that names a file, keeping where every part starts. */
const splitByFile = (code: string): FileSection[] => {
  const sections: FileSection[] = []
  let offset = 0

  for (const line of code.split('\n')) {
    const current = sections.at(-1)

    if (current === undefined || FILE_LINE.test(line)) {
      sections.push({ start: offset, lines: [line] })
    }

    if (current !== undefined && !FILE_LINE.test(line)) current.lines.push(line)

    offset += line.length + 1
  }

  return sections
}

/** The colors a line has for being in a diff, whatever the language of the file. */
const markLine = (line: string, start: number): TokenRange[] => {
  if (FILE_LINE.test(line)) return [{ className: 'heading', start, end: start + line.length }]

  if (SKIPPED_LINES.test(line)) {
    return [{ className: 'comment', start, end: start + line.length }]
  }

  if (line.startsWith('+')) return [{ className: 'inserted', start, end: start + 1 }]

  if (line.startsWith('-')) return [{ className: 'deleted', start, end: start + 1 }]

  return []
}

/** The code of a line without its marker. Blanks take the marker's place, so offsets still match. */
const keepCode = (line: string) => {
  if (FILE_LINE.test(line) || SKIPPED_LINES.test(line)) return ' '.repeat(line.length)

  return line.replace(/^[+-]/, ' ')
}

const tokenizeSection = (section: FileSection, context: TokenizerContext): TokenRange[] => {
  const ranges: TokenRange[] = []
  let offset = section.start

  for (const line of section.lines) {
    ranges.push(...markLine(line, offset))
    offset += line.length + 1
  }

  const language = FILE_EXTENSION.exec(section.lines[0] ?? '')?.[1]

  if (language === undefined || !context.hasLanguage(language)) return ranges

  const code = section.lines.map(keepCode).join('\n')

  for (const { className, start, end } of context.tokenize(code, language)) {
    ranges.push({ className, start: start + section.start, end: end + section.start })
  }

  return ranges
}

/**
 * A diff as the examples write it: the name of each file, then its lines. The code is colored in
 * the language of the file, where the library's own diff paints whole lines in a single color.
 */
export const diff = defineLanguage({
  name: 'diff',
  tokenize: (code, context) =>
    splitByFile(code).flatMap((section) => tokenizeSection(section, context)),
})

/** Marks the added and removed lines of a diff, so the page can tint each one from edge to edge. */
export const decorateDiff = (code: string): HighlightDecoration[] => {
  return code.split('\n').flatMap((line, index) => {
    if (line.startsWith('+')) return [{ className: 'th-line--inserted', lines: index + 1 }]

    if (line.startsWith('-')) return [{ className: 'th-line--deleted', lines: index + 1 }]

    return []
  })
}
