// Follows every element frame by frame while something happens to the page, and tells what moved: not what grew on
// both sides, not what the page scrolled, not what a transform animates.

import { elementBox, heightOf, toPage, widthOf } from '../probe/geometry.ts'
import type { Box } from '../probe/types.ts'

export type Axis = 'x' | 'y'

// One painted frame: boxes in page coordinates, and the parent of each element, so one that left is still placed.
export type Frame = { boxes: Map<Element, Box>; parents: Map<Element, Element | null> }

export type Move = { el: Element; axis: Axis; by: number; from: Box }

// Two frames in a row between which something moved.
export type Step = { before: Frame; after: Frame; moves: Move[]; at: number }

export type Recording = { first: Frame; last: Frame; steps: Step[] }

// Reading a box is cheap, a long page is not: past this many elements the rest are not followed.
const FOLLOWED = 2500
const MAX_STEPS = 40
const FONT_NEAR = 60
// Rounding in a fractional layout stays under half a pixel.
const STILL = 0.5

export const MOVE_CONTROLS = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="tab"], [role="link"], [role="radio"], [role="switch"], [role="checkbox"]'
const LANDMARKS = `${MOVE_CONTROLS}, h1, h2, h3, h4, label, img`

const hasOwnText = (el: Element) => [...el.childNodes].some((node) => node instanceof Text && node.data.trim() !== '')

// What a person looks at or aims for: controls, titles, pictures and anything with text of its own.
const isAnchor = (el: Element) => el.matches(LANDMARKS) || hasOwnText(el)

export const isBoxed = (box: Box | undefined): box is Box => box !== undefined && widthOf(box) > 0 && heightOf(box) > 0

export const takeFrame = (): Frame => {
  const frame: Frame = { boxes: new Map(), parents: new Map() }
  const all = document.body.querySelectorAll('*:not(script, style, template)')

  frame.boxes.set(document.body, toPage(elementBox(document.body)))

  for (let index = 0; index < all.length && index < FOLLOWED; index += 1) {
    const el = all[index]

    if (el === undefined) continue

    frame.boxes.set(el, toPage(elementBox(el)))
    frame.parents.set(el, el.parentElement)
  }

  return frame
}

const edges = (box: Box, axis: Axis) => (axis === 'x' ? { start: box.l, end: box.r } : { start: box.t, end: box.b })

export const startShift = (from: Box, to: Box, axis: Axis) => edges(to, axis).start - edges(from, axis).start

export const sizeOn = (box: Box | undefined, axis: Axis) => (isBoxed(box) ? edges(box, axis).end - edges(box, axis).start : 0)

// Both edges went the same way: the box moved. One edge only, or opposite ways: it grew or shrank in place.
export const shiftOf = (from: Box, to: Box, axis: Axis) => {
  const start = startShift(from, to, axis)
  const end = edges(to, axis).end - edges(from, axis).end

  if (Math.sign(start) !== Math.sign(end)) return 0


  return Math.abs(start) < Math.abs(end) ? start : end
}

const isTransformed = (style: CSSStyleDeclaration) => [style.transform, style.translate, style.scale, style.rotate].some((value) => value !== 'none' && value !== '')

// Motion by transform moves no neighbour, and a fixed box is laid out against the screen.
export const isOutOfLayout = (el: Element) => {
  for (let current: Element | null = el; current !== null && current !== document.body; current = current.parentElement) {
    const style = getComputedStyle(current)

    if (style.position === 'fixed' || isTransformed(style)) return true
  }

  return false
}

const movesOf = (el: Element, from: Box, to: Box): Move[] =>
  (['x', 'y'] as const).flatMap((axis) => {
    const by = shiftOf(from, to, axis)

    return Math.abs(by) < STILL ? [] : [{ el, axis, by, from }]
  })

export const movesBetween = (before: Frame, after: Frame): Move[] =>
  [...after.boxes].flatMap(([el, to]) => {
    const from = before.boxes.get(el)

    if (!isBoxed(from) || !isBoxed(to)) return []


    const moves = movesOf(el, from, to)

    return moves.length === 0 || !isAnchor(el) || isOutOfLayout(el) ? [] : moves
  })

const watchState: { recording: Recording | null; run: number; fontsAt: number[] } = { recording: null, run: 0, fontsAt: [] }

export const listenToFonts = () => {
  document.fonts.addEventListener('loadingdone', () => {
    watchState.fontsAt.push(performance.now())
  })
}

// The browser announces a font around the frame that first uses it, before or after.
export const isFontSwap = (step: Step) => watchState.fontsAt.some((at) => Math.abs(at - step.at) < FONT_NEAR)

const recordFrame = (recording: Recording) => {
  const frame = takeFrame()
  const moves = movesBetween(recording.last, frame)

  if (moves.length > 0 && recording.steps.length < MAX_STEPS) recording.steps.push({ before: recording.last, after: frame, moves, at: performance.now() })

  recording.last = frame
}

const follow = (run: number) => {
  const { recording } = watchState

  if (recording === null || run !== watchState.run) return


  recordFrame(recording)
  requestAnimationFrame(() => follow(run))
}

export const startWatch = () => {
  const first = takeFrame()

  watchState.run += 1
  watchState.recording = { first, last: first, steps: [] }

  const run = watchState.run

  requestAnimationFrame(() => follow(run))
}

export const stopWatch = (): Recording | null => {
  const { recording } = watchState

  if (recording !== null) recordFrame(recording)

  watchState.recording = null

  return recording
}
