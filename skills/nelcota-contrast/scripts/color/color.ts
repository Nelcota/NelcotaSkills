// WCAG 2 contrast in sRGB: relative luminance, ratios, alpha compositing and hex for the report.

export type Rgb = { r: number; g: number; b: number }

// a is 0..1; r, g and b are 0..255.
export type Rgba = Rgb & { a: number }

const MAX = 255
const HEX_BASE = 16

const toLinear = (channel: number) => {
  const value = channel / MAX

  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
}

export const luminance = (color: Rgb) => 0.2126 * toLinear(color.r) + 0.7152 * toLinear(color.g) + 0.0722 * toLinear(color.b)

export const ratioOfLuminance = (first: number, second: number) => (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05)

export const contrastRatio = (first: Rgb, second: Rgb) => ratioOfLuminance(luminance(first), luminance(second))

// The color seen when `top` is painted over an opaque `bottom`.
export const blend = (top: Rgba, bottom: Rgb): Rgb => ({
  r: top.r * top.a + bottom.r * (1 - top.a),
  g: top.g * top.a + bottom.g * (1 - top.a),
  b: top.b * top.a + bottom.b * (1 - top.a),
})

const clampChannel = (value: number) => Math.min(MAX, Math.max(0, Math.round(value)))

const hexPair = (value: number) => clampChannel(value).toString(HEX_BASE).padStart(2, '0')

export const toHex = (color: Rgb) => `#${hexPair(color.r)}${hexPair(color.g)}${hexPair(color.b)}`

const HEX = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i

export const fromHex = (text: string): Rgb | null => {
  const match = HEX.exec(text.trim())

  if (match === null) return null


  return { r: Number.parseInt(match[1] ?? '0', HEX_BASE), g: Number.parseInt(match[2] ?? '0', HEX_BASE), b: Number.parseInt(match[3] ?? '0', HEX_BASE) }
}

// WCAG never rounds: 4.499:1 fails 4.5:1. The report shows two decimals cut, not rounded, so it never shows a pass.
export const shownRatio = (ratio: number) => Math.floor(ratio * 100) / 100

export type Level = 'aa' | 'aaa'

// Large text is 24px, or 18.66px (14pt) at weight 700 and above.
export const isLargeText = (sizePx: number, weight: number) => sizePx >= 24 || (sizePx >= 18.66 && weight >= 700)

export const textNeed = (sizePx: number, weight: number, level: Level) => {
  const large = isLargeText(sizePx, weight)

  if (level === 'aaa') return large ? 4.5 : 7


  return large ? 3 : 4.5
}

// Icons and the edges of form fields: WCAG 1.4.11 asks 3:1 at both levels.
export const NON_TEXT_NEED = 3
