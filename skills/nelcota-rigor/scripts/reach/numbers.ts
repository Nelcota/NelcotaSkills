import type { Hunk } from './repository.ts'
import { closeness, type Group, type Line, type Place, placeAt, subjectOf } from './search.ts'
import { escapeForRegExp, plain } from './text.ts'

// needs: how close the line has to be to the change, since a round multiple is often a coincidence.
type Form = { pattern: RegExp; why: string; isDistinctive: boolean; needs: 1 | 2 }

const NUMBER = /(?<![\p{L}\p{N}_.])\d+(?:[.,]\d+)?/gu

const WORDS: Record<number, string> = {
  2: 'dois|duas|two|dobro|double|twice',
  3: 'tres|three|third|terceiro|terceira',
  4: 'quatro|four|quarto|quarta',
  5: 'cinco|five|quinto|quinta',
  6: 'seis|six|sexto',
  7: 'sete|seven|setimo|semana|week',
  8: 'oito|eight|oitavo',
  9: 'nove|nine|nono',
  10: 'dez|ten|tenth|decimo|decima',
  11: 'onze|eleven',
  12: 'doze|twelve|duzia|dozen',
  14: 'quatorze|catorze|fourteen|quinzena|fortnight',
  15: 'quinze|fifteen|quinzena',
  18: 'dezoito|eighteen',
  20: 'vinte|twenty',
  24: 'vinte e quatro|twenty.?four',
  30: 'trinta|thirty|mes|month',
  40: 'quarenta|forty',
  50: 'cinquenta|fifty|metade|half',
  60: 'sessenta|sixty',
  90: 'noventa|ninety|trimestre|quarter',
  100: 'cem|cento|hundred',
  200: 'duzentos|two hundred',
  365: 'ano|year',
  500: 'quinhentos|five hundred',
  1000: 'mil|thousand',
}

const tidy = (value: number) => Number(value.toFixed(6))

const written = (value: number) => escapeForRegExp(String(value)).replace(String.raw`\.`, '[.,]')

const digits = (value: number) => new RegExp(String.raw`(?<![\p{L}\p{N}_.,])0*${written(value)}${Number.isInteger(value) ? '' : '0*'}(?!\d|[.,]\d)`, 'u')

const asWord = (words: string) => new RegExp(String.raw`(?<![\p{L}\p{N}])(?:${words})(?![\p{L}\p{N}])`, 'u')

const isShort = (value: number) => String(value).length <= 6

const formsOf = (value: number): Form[] => {
  const related: [number, string][] = [
    [value / 100, `${value}% as a factor`],
    [1 + value / 100, `${value}% added`],
    [1 - value / 100, `${value}% taken off`],
    [1 / value, `one part in ${value}`],
    [value * 100, `${value} in hundredths or as a percentage`],
    [value * 1000, `${value} in thousandths`],
    [value * 60, `${value} in a smaller unit of time`],
  ]
  const words = WORDS[value]

  return [
    { pattern: digits(value), why: 'the same number', isDistinctive: false, needs: 1 },
    ...(words === undefined ? [] : [{ pattern: asWord(words), why: 'the same number in words', isDistinctive: false, needs: 1 as const }]),
    ...related
      .map(([number, why]): [number, string] => [tidy(number), why])
      .filter(([number]) => number > 0 && number !== 1 && number !== value && isShort(number))
      .map(([number, why]) => ({ pattern: digits(number), why, isDistinctive: !Number.isInteger(number), needs: Number.isInteger(number) ? (2 as const) : (1 as const) })),
  ]
}

const LIST = /\[([^[\]]*,[^[\]]*)\]/

const listLength = (text: string) => {
  const items = LIST.exec(text)?.[1]

  if (items === undefined) return 0

  return items.split(',').filter((item) => item.trim() !== '').length
}

const placeOf = (line: Line, value: number, forms: Form[], near: number): Place | null => {
  if (near === 0) return null

  const text = counted(line.plain)
  const form = forms.find(({ pattern, needs }) => near >= needs && pattern.test(text))

  if (form !== undefined) {
    return placeAt(line, { why: form.why, score: near * 2 + Number(form.isDistinctive), at: text.search(form.pattern) })
  }

  if (value < 3 || listLength(line.text) !== value) return null

  return placeAt(line, { why: `a list of ${value} items: one for each?`, score: near * 2, at: line.text.search(LIST) })
}

// The 10 of 2026-03-10 and of parseInt(text, 10) counts nothing.
const NOT_A_COUNT = /\d{4}-\d{2}(?:-\d{2})?|(?<=parseint\([^()]*(?:\([^()]*\))?[^()]*),\s*10(?=\))/giu

const counted = (text: string) => text.replaceAll(NOT_A_COUNT, (found) => ' '.repeat(found.length))

const numbersIn = (lines: string[]) => lines.flatMap((line) => [...counted(line).matchAll(NUMBER)].map((match) => Number(match[0].replace(',', '.'))))

const wordsIn = (lines: string[]) => {
  const text = plain(lines.join(' '))

  return Object.entries(WORDS)
    .filter(([, words]) => asWord(words.split('|')[0] ?? '').test(text))
    .map(([value]) => Number(value))
}

// Numbers that were there and are not any more. 0 and 1 are everywhere and say nothing.
const replacedNumbers = (hunk: Hunk) => {
  if (hunk.added.length === 0) return []

  const kept = new Set([...numbersIn(hunk.added), ...wordsIn(hunk.added)])

  return [...new Set([...numbersIn(hunk.removed), ...wordsIn(hunk.removed)])].filter((value) => value > 1 && !kept.has(value))
}

export const numberGroups = (hunks: Hunk[], lines: Line[]): Group[] =>
  hunks.flatMap((hunk) => {
    const subject = subjectOf(hunk)

    return replacedNumbers(hunk).map((value) => {
      const forms = formsOf(value)

      return {
        title: `${value} was replaced in ${hunk.file}:${hunk.line}. It may still be here, written the same or another way`,
        places: lines.flatMap((line) => placeOf(line, value, forms, closeness(hunk, subject, line)) ?? []),
      }
    })
  })
