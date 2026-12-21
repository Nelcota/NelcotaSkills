// Scrolls the page a screen at a time. On each screen: what is wholly in view, one capture as it is and one
// bare (no glyphs, no icons), and every element read from the difference. What a sticky bar covers shows the bar
// in both captures, so it leaves no ink and is not judged against a background nobody sees.

import { NON_TEXT_NEED, textNeed, type Level, type Rgb } from '../color/color.ts'
import { readEdge, type EdgeReading } from '../color/edge.ts'
import { inkOf, mergeSamples, readSamples, samplesForColor, samplesFromPixels, type Reading, type Samples } from '../color/measure.ts'
import { decodePng, type Image } from '../color/png.ts'
import type { Fade, Kind, Paint, Seen } from '../probe/types.ts'
import { isRecord } from '../kit/result.ts'
import type { Page } from './page.ts'

export type Measured = {
  key: number
  kind: Kind
  sel: string
  need: number
  aa: number
  paint: Paint | null
  fade: Fade | null
  samples: Samples | null
  text: Reading | null
  edge: EdgeReading | null
}

export type Scan = { measured: Measured[]; unseen: number; screens: number; first: Buffer | null }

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
  const inks = seen.boxes.flatMap((box) => inkOf(drawn, bare, box))

  if (inks.length === 0) return null


  return seen.paint === null ? samplesFromPixels(inks) : samplesForColor(inks, seen.paint)
}

type Pair = { drawn: Image; bare: Image }

const measureOne = (seen: Seen, pair: Pair, level: Level): Measured | null => {
  const base = { key: seen.key, kind: seen.kind, sel: seen.sel, paint: seen.paint, fade: seen.fade, ...needsOf(seen, level) }
  const [box] = seen.boxes

  if (seen.kind === 'field') return box === undefined ? null : { ...base, samples: null, text: null, edge: readEdge(pair.drawn, box, seen.borders) }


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

const isSize = (value: unknown): value is { scroll: number; view: number } => isRecord(value) && typeof value['scroll'] === 'number' && typeof value['view'] === 'number'

// Screens overlap by a quarter: a line under a sticky header at the top of one screen is clear on the next.
const STEP = 0.75

const screenCount = async (page: Page, max: number) => {
  const size = await page.evaluate('({ scroll: document.documentElement.scrollHeight, view: innerHeight })')

  if (!isSize(size) || size.scroll <= size.view) return 1


  return Math.min(max, 1 + Math.ceil((size.scroll - size.view) / (size.view * STEP)))
}

const merge = (known: Measured | undefined, next: Measured): Measured => {
  if (known === undefined) return next


  const [first, second] = [known.samples, next.samples]

  return first === null || second === null ? known : { ...known, samples: mergeSamples(first, second) }
}

type State = { found: Map<number, Measured>; done: Set<number>; unseen: Set<number>; first: Buffer | null }

const scanScreen = async (page: Page, state: State, level: Level) => {
  const seen = await visibleNow(page, [...state.done])
  const { drawnPng, pair } = await capturePair(page)

  state.first ??= drawnPng

  for (const entry of seen) {
    const measured = measureOne(entry, pair, level)

    if (measured === null) {
      state.unseen.add(entry.key)

      continue
    }

    state.found.set(entry.key, merge(state.found.get(entry.key), measured))
    state.done.add(entry.key)
    state.unseen.delete(entry.key)
  }
}

// The samples of every screen are read together, against the element's own need.
const finish = (measured: Measured): Measured => (measured.samples === null ? measured : { ...measured, text: readSamples(measured.samples, measured.need) })

export const scanPage = async (page: Page, level: Level, maxScreens: number): Promise<Scan> => {
  const screens = await screenCount(page, maxScreens)
  const state: State = { found: new Map(), done: new Set(), unseen: new Set(), first: null }

  for (let screen = 0; screen < screens; screen += 1) {
    await page.evaluate(`window.scrollTo(0, ${String(screen * STEP)} * innerHeight)`)
    await page.frame()
    await scanScreen(page, state, level)
  }

  await page.evaluate('window.scrollTo(0, 0)')

  return { measured: [...state.found.values()].map(finish), unseen: state.unseen.size, screens, first: state.first }
}

export const backgroundsOf = (measured: Measured): Rgb[] => {
  if (measured.edge !== null) return [measured.edge.around]


  return measured.samples?.backgrounds ?? []
}
