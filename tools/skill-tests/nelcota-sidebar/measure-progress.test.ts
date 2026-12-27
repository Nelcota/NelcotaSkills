import { beforeAll, expect, test } from 'bun:test'
import { Script } from 'node:vm'

import { loadSnippets } from '#skills/nelcota-sidebar/scripts/measure-browser.ts'
import { startsSlowly } from '#skills/nelcota-sidebar/scripts/measure-states.ts'

type Sample = { at: number; clock?: number | null; width: number }

// Defined in the page by the tracker snippet of measure.md.
declare global {
  var readProgress: (samples: Sample[], startWidth: number, finalWidth: number) => string
}

// The collapse curve of collapse.md, cubic-bezier(0.23, 1, 0.32, 1), and an ease-in-out.
const bezier = (x1: number, y1: number, x2: number, y2: number) => (time: number) => {
  const along = (a: number, b: number, s: number) =>
    3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3

  let low = 0
  let high = 1

  for (let step = 0; step < 50; step += 1) {
    const middle = (low + high) / 2

    if (along(x1, x2, middle) < time) low = middle

    if (along(x1, x2, middle) >= time) high = middle
  }

  return along(y1, y2, low)
}

const COLLAPSE = bezier(0.23, 1, 0.32, 1)
const EASE_IN_OUT = bezier(0.42, 0, 0.58, 1)

// A 240 → 48 close sampled every `frame` ms from the frame that starts the transition (at 1000).
const close = (curve: (time: number) => number, frame: number): Sample[] =>
  Array.from({ length: Math.ceil(400 / frame) }, (_, index) => {
    const elapsed = index * frame

    return { at: 1000 + elapsed, width: 240 - 192 * curve(Math.min(1, elapsed / 200)) }
  })

const judge = (samples: Sample[]) => {
  const progress = globalThis.readProgress(samples, 240, 48)

  return { progress, isSlow: startsSlowly(progress) }
}

beforeAll(() => {
  new Script(loadSnippets()).runInThisContext()
})

test('the collapse curve passes at 60 frames a second', () => {
  expect(judge(close(COLLAPSE, 16.7))).toEqual({ progress: '34% at 17ms', isSlow: false })
})

test('the collapse curve passes in a browser that draws every 3.5ms', () => {
  const { progress, isSlow } = judge(close(COLLAPSE, 3.5))

  expect(progress).toBe('29% at 14ms')
  expect(isSlow).toBe(false)
})

// A busy computer: the browser holds the transition back for a frame, with its clock at 0.
const holdBack = (samples: Sample[]): Sample[] => [
  { at: 983.3, clock: 0, width: 240 },
  ...samples.map((sample) => ({ ...sample, clock: sample.at - 1000 })),
]

test('a transition the browser starts a frame late is judged by its own clock', () => {
  expect(judge(holdBack(close(COLLAPSE, 16.7)))).toEqual({
    progress: '34% at 17ms',
    isSlow: false,
  })
  expect(judge(holdBack(close(EASE_IN_OUT, 16.7))).isSlow).toBe(true)
})

test('frames before and after the transition, which have no clock, are not judged', () => {
  const samples = [
    { at: 966.6, clock: null, width: 240 },
    ...holdBack(close(COLLAPSE, 16.7)),
    { at: 1417, clock: null, width: 48 },
  ]

  expect(judge(samples).progress).toBe('34% at 17ms')
})

test('an ease-in-out is caught at either frame rate', () => {
  expect(judge(close(EASE_IN_OUT, 16.7)).isSlow).toBe(true)
  expect(judge(close(EASE_IN_OUT, 3.5)).isSlow).toBe(true)
})

test('a width that does not change, or a single frame, gives nothing to judge', () => {
  expect(globalThis.readProgress([{ at: 0, width: 48 }], 48, 48)).toBe('width did not change')
  expect(globalThis.readProgress([{ at: 0, width: 240 }], 240, 48)).toBe('no frame to judge')
  expect(globalThis.readProgress([], 240, 48)).toBe('no frame to judge')
})

test('the curve is judged only between one and two frames into the transition', () => {
  expect(startsSlowly('34% at 17ms')).toBe(false)
  expect(startsSlowly('4% at 17ms')).toBe(true)
  expect(startsSlowly('9% at 4ms')).toBe(false)
  expect(startsSlowly('4% at 34ms')).toBe(true)
  expect(startsSlowly('20% at 62ms')).toBe(false)
  expect(startsSlowly('width did not change')).toBe(false)
  expect(startsSlowly('no frame to judge')).toBe(false)
})
