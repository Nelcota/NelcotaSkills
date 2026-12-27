// The detectors' arithmetic: WCAG contrast and CLS session windows.

import { expect, test } from 'bun:test'

import {
  blend,
  contrastRatio,
  floorRatio,
  parseRgb,
  requiredRatio,
  toHex,
} from '#skills/nelcota-chaos/scripts/probe/color.ts'
import {
  clsSeverity,
  worstWindow,
  type Shift,
} from '#skills/nelcota-chaos/scripts/probe/shift.ts'
import { splitWords, unbrokenParts } from '#skills/nelcota-chaos/scripts/probe/split.ts'
import {
  isLoadingText,
  knownTexts,
  newTexts,
  textKey,
} from '#skills/nelcota-chaos/scripts/probe/states.ts'

const WHITE = { r: 255, g: 255, b: 255, a: 1 }

const contrastFollowsWcag = () => {
  const black = parseRgb('rgb(0, 0, 0)')
  const grey = parseRgb('rgb(163, 163, 173)')

  expect(black).not.toBeNull()
  expect(grey).not.toBeNull()

  if (black === null || grey === null) return

  expect(contrastRatio(black, WHITE)).toBe(21)
  expect(contrastRatio(grey, WHITE)).toBe(2.5)
  expect(toHex(grey)).toBe('#a3a3ad')
}

const floorIgnoresFloatNoise = () => {
  // 4.35 * 100 is 434.99999999999994 in floating point: a plain floor would report 4.34.
  expect(floorRatio(4.35)).toBe(4.35)
  expect(floorRatio(2.9999999999999996)).toBe(3)
  expect(floorRatio(4.499)).toBe(4.49)
  expect(floorRatio(2.999)).toBe(2.99)
}

const largeTextNeedsLess = () => {
  expect(requiredRatio(16, 400)).toBe(4.5)
  expect(requiredRatio(24, 400)).toBe(3)
  expect(requiredRatio(18.67, 700)).toBe(3)
  expect(requiredRatio(18.67, 400)).toBe(4.5)
}

const blendsTranslucentText = () => {
  const half = parseRgb('rgba(0, 0, 0, 0.5)')

  expect(half?.a).toBe(0.5)

  if (half === null) return

  expect(toHex(blend(half, WHITE))).toBe('#808080')
}

const shift = (time: number, value: number): Shift => ({ time, value, node: null, area: 1 })

const clsFollowsWebDevBands = () => {
  expect(clsSeverity(0.05)).toBeNull()
  expect(clsSeverity(0.1)).toBeNull()
  expect(clsSeverity(0.1001)).toBe('warning')
  expect(clsSeverity(0.25)).toBe('warning')
  expect(clsSeverity(0.2501)).toBe('major')
}

const groupsShiftsInSessionWindows = () => {
  expect(worstWindow([])).toBeNull()

  // 0 and 500ms share a window; 2s later a new one starts.
  const worst = worstWindow([shift(0, 0.05), shift(500, 0.06), shift(2500, 0.08)])

  expect(worst?.value).toBeCloseTo(0.11)
  expect(worst?.shifts).toHaveLength(2)
}

const windowsEndAfterFiveSeconds = () => {
  const shifts = Array.from({ length: 12 }, (_, index) => shift(index * 600, 0.02))
  const worst = worstWindow(shifts)

  // At 600ms apart, a window holds the shifts of its first 5 seconds: 0 to 4800ms, nine of them.
  expect(worst?.shifts).toHaveLength(9)
}

const loadingTextAvoidsNormalEllipsis = () => {
  expect(isLoadingText('Loading…')).toBe(true)
  expect(isLoadingText('Loading payments...')).toBe(true)
  expect(isLoadingText('Fetching data')).toBe(true)
  expect(isLoadingText('Saving…')).toBe(true)
  expect(isLoadingText('Processing...')).toBe(true)
  expect(isLoadingText('Carregando')).toBe(true)
  expect(isLoadingText('Please wait…')).toBe(true)
  expect(isLoadingText('...')).toBe(true)
  expect(isLoadingText('…')).toBe(true)
  expect(isLoadingText('More…')).toBe(false)
  expect(isLoadingText('Save as...')).toBe(false)
  expect(isLoadingText('No items yet...')).toBe(false)
  expect(isLoadingText('...and more')).toBe(false)
  expect(isLoadingText(`Loading ${'a'.repeat(40)}`)).toBe(false)
}

test('contrast is the WCAG ratio, floored to two decimals', contrastFollowsWcag)

test(
  'the floor to two decimals ignores floating point noise, not real shortfalls',
  floorIgnoresFloatNoise,
)

test('large text (24px, or 18.66px bold) needs 3:1', largeTextNeedsLess)

test('translucent text is blended over its background first', blendsTranslucentText)

test(
  'CLS follows the web.dev bands: 0.1 is good, 0.25 is still a warning',
  clsFollowsWebDevBands,
)

test('layout shifts less than 1s apart add up in one window', groupsShiftsInSessionWindows)

test('a session window lasts at most 5s', windowsEndAfterFiveSeconds)

test(
  'loading text requires a loading phrase or standalone ellipsis',
  loadingTextAvoidsNormalEllipsis,
)

// Every text of the baseline is remembered, however long: a long footer left out of the snapshot would pass for
// new feedback in every later run.
const longTextsAreKnown = () => {
  const footer = `© 2026 ${'Terms, privacy and cookies. '.repeat(10)}`
  const known = new Set(knownTexts(['Users', footer]))

  expect(newTexts([footer, 'Users', 'Could not load users'], known)).toEqual([
    'Could not load users',
  ])
  expect(textKey('Users')).toBe('Users')
  expect(textKey(footer).length).toBeLessThan(30)
  expect(textKey(footer)).not.toBe(textKey(`${footer}.`))
}

test('long texts are remembered by a key, so they never look new', longTextsAreKnown)

// A line may end at a hyphen, a slash or between two Chinese characters: only a break inside a part is a cut word.
const knowsWhereAWordMayBreak = () => {
  const partsOf = (text: string) =>
    splitWords(text).flatMap((word) =>
      unbrokenParts(word).map((part) => [part.text, part.start]),
    )

  expect(partsOf('Preço R$ 1.200,00')).toEqual([
    ['Preço', 0],
    ['R$', 6],
    ['1.200,00', 9],
  ])
  expect(partsOf('guarda-chuva')).toEqual([
    ['guarda', 0],
    ['chuva', 7],
  ])
  expect(partsOf('東京都')).toEqual([])
}

test('a word is only cut where no line may end', knowsWhereAWordMayBreak)
