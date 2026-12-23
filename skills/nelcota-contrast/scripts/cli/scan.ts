// Scrolls the page a screen at a time. On each screen: what is wholly in view, one capture as it is and one
// bare (no glyphs, no icons), and every element read from the difference. What a sticky bar covers shows the bar
// in both captures, so it leaves no ink and is not judged against a background nobody sees.

import { NON_TEXT_NEED, textNeed, type Level, type Rgb } from '../color/color.ts'
import { readEdge, type EdgeReading } from '../color/edge.ts'
import type { PictureReading } from '../color/picture.ts'
import { inkOf, mergeSamples, readSamples, samplesForColor, samplesFromPixels, type Reading, type Samples } from '../color/measure.ts'
import { decodePng, type Image } from '../color/png.ts'
import type { Back, Box, Fade, Kind, Paint, PictureInfo, Seen } from '../probe/types.ts'
import { isRecord } from '../kit/result.ts'
import { checkStillOpen } from './open.ts'
import type { Page } from './page.ts'
import { readPictures } from './pictures.ts'
import type { Plan } from './plan.ts'

export type Measured = {
  key: number
  kind: Kind
  sel: string
  need: number
  aa: number
  paint: Paint | null
  fade: Fade | null
  shadow?: boolean
  samples: Samples | null
  text: Reading | null
  edge: EdgeReading | null
  picture?: PictureReading & { info: PictureInfo | null }
  back?: Back | null
}

// missed: screens left out by --max-screens.
export type Scan = { measured: Measured[]; unseen: number; screens: number; missed: number; first: Buffer | null }

const isSeen = (value: unknown): value is Seen => isRecord(value) && typeof value['key'] === 'number' && typeof value['kind'] === 'string' && Array.isArray(value['boxes'])

const visibleNow = async (page: Page, done: number[]) => {
  const raw = await page.evaluate(`globalThis.__contrast.visible(${JSON.stringify(done)})`)

  return Array.isArray(raw) ? raw.filter(isSeen) : []
}

const needsOf = (seen: Seen, level: Level) => {
  if (seen.kind === 'icon' || seen.kind === 'field') return { need: NON_TEXT_NEED, aa: NON_TEXT_NEED }


  return { need: textNeed(seen.size, seen.weight, level), aa: textNeed(seen.size, seen.weight, 'aa') }
}

const samplesOf = (seen: Seen, drawn: Image, bare: Image): Samples | null => {
  // Seen through a layer over all of it, such as the backdrop of a modal: the layer mutes it, not its own color.
  if (seen.cover === 'all') return null


  const inks = seen.boxes.flatMap((box) => inkOf(drawn, bare, box))

  if (inks.length === 0) return null


  return seen.paint === null ? samplesFromPixels(inks) : samplesForColor(inks, seen.paint)
}

type Pair = { drawn: Image; bare: Image }

const measureOne = (seen: Seen, pair: Pair, level: Level): Measured | null => {
  const base = { key: seen.key, kind: seen.kind, sel: seen.sel, paint: seen.paint, fade: seen.fade, shadow: seen.shadow, back: seen.back, ...needsOf(seen, level) }
  const [box] = seen.boxes

  // With a bar over it, the pixels around a field are the bar's: another screen may show it clear.
  if (seen.kind === 'field') return box === undefined || seen.cover !== 'none' ? null : { ...base, samples: null, text: null, edge: readEdge(pair.drawn, box, seen.borders) }


  const samples = samplesOf(seen, pair.drawn, pair.bare)

  return samples === null ? null : { ...base, samples, text: null, edge: null }
}

const capturePair = async (page: Page) => {
  await page.evaluate('globalThis.__contrast.still()')
  await page.frame()

  const drawnPng = await page.capture()

  await page.evaluate('globalThis.__contrast.bare()')
  await page.frame()

  const barePng = await page.capture()

  await page.evaluate('globalThis.__contrast.unbare()')
  await page.frame()

  return { drawnPng, pair: { drawn: decodePng(drawnPng), bare: decodePng(barePng) } }
}

const touches = (first: Box, second: Box) => first.x < second.x + second.w + 1 && second.x < first.x + first.w + 1 && first.y < second.y + second.h + 1 && second.y < first.y + first.h + 1

const sharesArea = (first: Seen, second: Seen) => first.boxes.some((box) => second.boxes.some((other) => touches(box, other)))

// More layers of pictures than this on one screen are left as not read, rather than captured one by one.
const MAX_PICTURE_BATCHES = 6

// Elements that share no area can be hidden together: a screen needs a capture or two, not one per element.
export const batchesOf = (seen: Seen[]): Seen[][] => {
  const batches: Seen[][] = []

  for (const entry of seen) {
    const free = batches.find((batch) => !batch.some((other) => sharesArea(entry, other)))

    if (free === undefined) {
      batches.push([entry])

      continue
    }

    free.push(entry)
  }

  return batches
}

// For elements that share their area: a capture with their glyphs alone hidden, so the difference is only theirs.
const captureOwn = async (page: Page, seen: Seen[]) => {
  const bareOf = new Map<number, Image>()

  for (const batch of batchesOf(seen.filter((entry) => entry.shared))) {
    await page.evaluate(`globalThis.__contrast.solo(${JSON.stringify(batch.map((entry) => entry.key))})`)
    await page.frame()

    const image = decodePng(await page.capture())

    await page.evaluate('globalThis.__contrast.unsolo()')
    await page.frame()

    for (const entry of batch) bareOf.set(entry.key, image)
  }

  return bareOf
}

const isSize = (value: unknown): value is { scroll: number; view: number } => isRecord(value) && typeof value['scroll'] === 'number' && typeof value['view'] === 'number'

// Screens overlap by a quarter: a line under a sticky header at the top of one screen is clear on the next.
const STEP = 0.75

const screenCount = async (page: Page) => {
  const size = await page.evaluate('({ scroll: document.documentElement.scrollHeight, view: innerHeight })')

  if (!isSize(size) || size.scroll <= size.view) return 1


  return 1 + Math.ceil((size.scroll - size.view) / (size.view * STEP))
}

const merge = (known: Measured | undefined, next: Measured): Measured => {
  if (known === undefined) return next


  const [first, second] = [known.samples, next.samples]

  return first === null || second === null ? known : { ...known, samples: mergeSamples(first, second) }
}

type Asked = Pick<Plan, 'level' | 'maxScreens' | 'expect' | 'scope'>

type State = { found: Map<number, Measured>; done: Set<number>; unseen: Set<number>; first: Buffer | null }

const keep = (state: State, measured: Measured) => {
  state.found.set(measured.key, merge(state.found.get(measured.key), measured))
  state.done.add(measured.key)
  state.unseen.delete(measured.key)
}

// An empty canvas or an image that did not load has nothing to judge: it is done, and not counted.
const scanPictures = async (page: Page, state: State, pictures: Seen[], real: Image) => {
  const batches = batchesOf(pictures.filter((entry) => entry.cover === 'none'))
  const read = await readPictures(page, batches.slice(0, MAX_PICTURE_BATCHES), real)

  // Decoration under something else is no loss.
  for (const entry of pictures) {
    if (entry.picture?.says === true) state.unseen.add(entry.key)
  }

  for (const key of read.blank) {
    state.done.add(key)
    state.unseen.delete(key)
  }

  for (const measured of read.measured) keep(state, measured)
}

const scanScreen = async (page: Page, state: State, level: Level) => {
  const all = await visibleNow(page, [...state.done])

  if (all.length === 0 && state.first !== null) return

  const seen = all.filter((entry) => entry.kind !== 'picture')

  const { drawnPng, pair } = await capturePair(page)
  const bareOf = await captureOwn(page, seen)

  state.first ??= drawnPng

  for (const entry of seen) {
    const measured = measureOne(entry, { drawn: pair.drawn, bare: bareOf.get(entry.key) ?? pair.bare }, level)

    if (measured === null) {
      state.unseen.add(entry.key)

      continue
    }

    keep(state, measured)
  }

  await scanPictures(page, state, all.filter((entry) => entry.kind === 'picture'), pair.bare)
}

// The samples of every screen are read together, against the element's own need.
const finish = (measured: Measured): Measured => (measured.samples === null ? measured : { ...measured, text: readSamples(measured.samples, measured.need) })

// Columns, lists and wide tables with a scroll of their own, a step at a time, down and then across.
const scanAreas = async (page: Page, state: State, { level, maxScreens, expect, scope }: Asked) => {
  const found = await page.evaluate(`globalThis.__contrast.areaPositions(${JSON.stringify(scope)})`)
  const positions = Array.isArray(found) ? found : []

  for (const position of positions.slice(0, maxScreens)) {
    await page.evaluate(`globalThis.__contrast.scrollArea(${JSON.stringify(position)})`)
    await page.frame()
    await scanScreen(page, state, level)
    await checkStillOpen(page, expect)
  }

  await page.evaluate('globalThis.__contrast.resetAreas()')

  return { read: Math.min(positions.length, maxScreens), missed: Math.max(0, positions.length - maxScreens) }
}

export const scanPage = async (page: Page, asked: Asked): Promise<Scan> => {
  const { level, maxScreens, expect } = asked
  const all = await screenCount(page)
  const screens = Math.min(all, maxScreens)
  const state: State = { found: new Map(), done: new Set(), unseen: new Set(), first: null }

  for (let screen = 0; screen < screens; screen += 1) {
    await page.evaluate(`window.scrollTo(0, ${String(screen * STEP)} * innerHeight)`)
    await page.frame()
    await scanScreen(page, state, level)
    await checkStillOpen(page, expect)
  }

  await page.evaluate('window.scrollTo(0, 0)')

  const areas = await scanAreas(page, state, asked)

  return { measured: [...state.found.values()].map(finish), unseen: state.unseen.size, screens: screens + areas.read, missed: all - screens + areas.missed, first: state.first }
}

export const backgroundsOf = (measured: Measured): Rgb[] => {
  if (measured.edge !== null) return [measured.edge.around]


  return measured.samples?.backgrounds ?? []
}
