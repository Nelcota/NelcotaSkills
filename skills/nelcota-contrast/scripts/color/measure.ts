// Contrast read from pixels. Two captures of the same screen, one with the text and icons drawn and one without,
// differ only where the glyphs are: that footprint is where the text sits, and the capture without them is the
// real background under every glyph, whatever painted it (image, gradient, blur, a layer on top).

import { blend, contrastRatio, luminance, ratioOfLuminance, type Rgb, type Rgba } from './color.ts'
import type { Image } from './png.ts'

export type Box = { x: number; y: number; w: number; h: number }

export type Samples = { ratios: number[]; backgrounds: Rgb[]; inks: Rgb[] }

// A channel sum under this is compression noise or a subpixel shift, not a glyph.
const INK_THRESHOLD = 30
// Pixels kept per element for the scrim and color suggestions: enough to see an image, small enough to sort.
const KEEP = 256

const pixelAt = (image: Image, x: number, y: number): Rgb => {
  const offset = (y * image.width + x) * 4

  return { r: image.data[offset] ?? 0, g: image.data[offset + 1] ?? 0, b: image.data[offset + 2] ?? 0 }
}

const distance = (first: Rgb, second: Rgb) => Math.abs(first.r - second.r) + Math.abs(first.g - second.g) + Math.abs(first.b - second.b)

const spanOf = (box: Box, image: Image) => ({
  left: Math.max(0, Math.floor(box.x)),
  top: Math.max(0, Math.floor(box.y)),
  right: Math.min(image.width, Math.ceil(box.x + box.w)),
  bottom: Math.min(image.height, Math.ceil(box.y + box.h)),
})

type Ink = { seen: Rgb; under: Rgb; strength: number }

// Every pixel of the box where the two captures differ: the glyphs, with what is under each one.
export const inkOf = (drawn: Image, bare: Image, box: Box): Ink[] => {
  const span = spanOf(box, drawn)
  const inks: Ink[] = []

  for (let y = span.top; y < span.bottom; y += 1) {
    for (let x = span.left; x < span.right; x += 1) {
      const seen = pixelAt(drawn, x, y)
      const under = pixelAt(bare, x, y)
      const strength = distance(seen, under)

      if (strength > INK_THRESHOLD) inks.push({ seen, under, strength })
    }
  }

  return inks
}


const thin = <T>(values: T[], keep: number) => {
  if (values.length <= keep) return values


  const step = values.length / keep

  return Array.from({ length: keep }, (_, index) => values[Math.floor(index * step)]).filter((value) => value !== undefined)
}

// The text color is known from CSS, so each glyph pixel is judged as that color over what is under it.
// Edge pixels, half glyph and half background, never pull the reading down.
export const samplesForColor = (inks: Ink[], text: Rgba): Samples => ({
  ratios: inks.map((ink) => contrastRatio(blend(text, ink.under), ink.under)),
  backgrounds: thin(inks.map((ink) => ink.under), KEEP),
  inks: [blend(text, inks[0]?.under ?? { r: 0, g: 0, b: 0 })],
})

// Gradient text, blend modes and icons have no single color: the strongest quarter of the ink, the glyph cores,
// is compared with what is under it.
export const samplesFromPixels = (inks: Ink[]): Samples => {
  const cores = inks.toSorted((first, second) => second.strength - first.strength).slice(0, Math.max(1, Math.ceil(inks.length / 4)))

  return {
    ratios: cores.map((ink) => contrastRatio(ink.seen, ink.under)),
    backgrounds: thin(cores.map((ink) => ink.under), KEEP),
    inks: thin(cores.map((ink) => ink.seen), KEEP),
  }
}

export const mergeSamples = (first: Samples, second: Samples): Samples => ({
  ratios: [...first.ratios, ...second.ratios],
  backgrounds: thin([...first.backgrounds, ...second.backgrounds], KEEP),
  inks: thin([...first.inks, ...second.inks], KEEP),
})

// low: the ratio of the worst fiftieth. darkest / lightest: the ends of the background, for an image or a gradient.
export type Reading = { worst: number; low: number; median: number; below: number; varied: boolean; background: Rgb; darkest: Rgb; lightest: Rgb; ink: Rgb }

const quantile = (sorted: number[], share: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0

// A background whose brightest and darkest tenth differ this much is an image or a gradient, not a flat color.
const VARIED = 1.25
const WORST_SHARE = 0.1
const LOW_SHARE = 0.02

const medianColor = (colors: Rgb[]) => colors.toSorted((first, second) => luminance(first) - luminance(second))[Math.floor(colors.length / 2)] ?? { r: 0, g: 0, b: 0 }

const endsOf = (colors: Rgb[]) => {
  const sorted = colors.toSorted((first, second) => luminance(first) - luminance(second))
  const black = { r: 0, g: 0, b: 0 }

  return { darkest: sorted[Math.floor(sorted.length * LOW_SHARE)] ?? black, lightest: sorted[Math.ceil(sorted.length * (1 - LOW_SHARE)) - 1] ?? black }
}

const isVaried = (backgrounds: Rgb[]) => {
  const levels = backgrounds.map(luminance).toSorted((first, second) => first - second)

  return ratioOfLuminance(quantile(levels, WORST_SHARE), quantile(levels, 1 - WORST_SHARE)) > VARIED
}

// worst: the ratio the hardest tenth of the text gets. On a flat background it equals the median.
export const readSamples = (samples: Samples, need: number): Reading | null => {
  if (samples.ratios.length === 0) return null


  const sorted = samples.ratios.toSorted((first, second) => first - second)
  const varied = isVaried(samples.backgrounds)

  return {
    worst: varied ? quantile(sorted, WORST_SHARE) : quantile(sorted, 0.5),
    low: quantile(sorted, LOW_SHARE),
    median: quantile(sorted, 0.5),
    below: sorted.filter((ratio) => ratio < need).length / sorted.length,
    varied,
    background: medianColor(samples.backgrounds),
    ...endsOf(samples.backgrounds),
    ink: medianColor(samples.inks),
  }
}
