// Fixes as values: the nearest color of the same hue that passes on every background it sits on, and the
// lightest scrim that lifts text over an image to the ratio it needs.

import { blend, contrastRatio, type Rgb } from './color.ts'

type Oklch = { l: number; c: number; h: number }

const MAX = 255
// Aim a little over the line, so a rounding in the browser or a designer's tool never lands it below.
const MARGIN = 0.05
const L_STEP = 0.004
const C_STEP = 0.004

const toLinear = (channel: number) => {
  const value = channel / MAX

  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
}

const fromLinear = (value: number) => (value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055) * MAX

const toOklch = (color: Rgb): Oklch => {
  const [r, g, b] = [toLinear(color.r), toLinear(color.g), toLinear(color.b)]
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const lightness = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s

  return { l: lightness, c: Math.hypot(a, bb), h: Math.atan2(bb, a) }
}

// Linear sRGB of an OKLCH color, possibly outside 0..1 when the color is out of gamut.
const linearOf = (color: Oklch) => {
  const a = color.c * Math.cos(color.h)
  const b = color.c * Math.sin(color.h)
  const l = (color.l + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (color.l - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (color.l - 0.0894841775 * a - 1.291485548 * b) ** 3

  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
}

const inGamut = (channels: number[]) => channels.every((value) => value >= -1e-4 && value <= 1 + 1e-4)

// Out of gamut, chroma drops until the color fits: the hue stays, the color only gets a little greyer.
const toRgb = (color: Oklch): Rgb => {
  let chroma = color.c
  let channels = linearOf(color)

  while (!inGamut(channels) && chroma > 0) {
    chroma = Math.max(0, chroma - C_STEP)
    channels = linearOf({ ...color, c: chroma })
  }

  const [r = 0, g = 0, b = 0] = channels.map((value) => Math.round(fromLinear(Math.min(1, Math.max(0, value)))))

  return { r, g, b }
}

const passesAll = (color: Rgb, backgrounds: Rgb[], need: number) => backgrounds.every((background) => contrastRatio(color, background) >= need + MARGIN)

const walkLightness = (start: Oklch, direction: 1 | -1, backgrounds: Rgb[], need: number) => {
  for (let lightness = start.l; lightness >= 0 && lightness <= 1; lightness += direction * L_STEP) {
    const candidate = toRgb({ ...start, l: lightness })

    if (passesAll(candidate, backgrounds, need)) return { color: candidate, distance: Math.abs(lightness - start.l) }
  }

  return null
}

// Only lightness moves; of the lighter and the darker answer, the one closer to the original wins.
export const nearestPassing = (color: Rgb, backgrounds: Rgb[], need: number): Rgb | null => {
  if (backgrounds.length === 0) return null


  const start = toOklch(color)
  const found = [walkLightness(start, 1, backgrounds, need), walkLightness(start, -1, backgrounds, need)].filter((entry) => entry !== null)
  const [best] = found.toSorted((first, second) => first.distance - second.distance)

  return best?.color ?? null
}

export type Scrim = { color: 'black' | 'white'; alpha: number }

const BLACK: Rgb = { r: 0, g: 0, b: 0 }
const WHITE: Rgb = { r: MAX, g: MAX, b: MAX }
const SCRIM_STEP = 0.05
// Under this share of the text failing, the reading is a stray pixel or two; the same share the audit uses.
const WORST_SHARE = 0.1

const worstRatio = (text: Rgb, backgrounds: Rgb[]) => {
  const ratios = backgrounds.map((background) => contrastRatio(text, background)).toSorted((first, second) => first - second)

  return ratios[Math.floor(ratios.length * WORST_SHARE)] ?? 0
}

// Light text gets a dark scrim and dark text a light one: the lightest one that lifts the worst tenth over the line.
export const scrimFor = (text: Rgb, backgrounds: Rgb[], need: number): Scrim | null => {
  if (backgrounds.length === 0) return null


  const isLightText = contrastRatio(text, BLACK) >= contrastRatio(text, WHITE)
  const veil = isLightText ? BLACK : WHITE

  for (let alpha = SCRIM_STEP; alpha < 1; alpha += SCRIM_STEP) {
    const covered = backgrounds.map((background) => blend({ ...veil, a: alpha }, background))

    if (worstRatio(text, covered) >= need + MARGIN) return { color: isLightText ? 'black' : 'white', alpha: Math.round(alpha * 100) / 100 }
  }

  return null
}
