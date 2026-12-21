// Whether a form field shows where it is: its border against what surrounds it, or its fill against the page.
// WCAG 1.4.11 asks 3:1 for at least one of them; a field with neither is a blank space to click into.

import { blend, contrastRatio, luminance, type Rgb, type Rgba } from './color.ts'
import type { Box } from './measure.ts'
import type { Image } from './png.ts'

export type Side = 'top' | 'right' | 'bottom' | 'left'

export type Border = { side: Side; width: number; color: Rgba }

export type EdgeReading = { ratio: number; by: 'border' | 'fill' | 'none'; edge: Rgb; around: Rgb; side: Side | null }

// Bands of pixels sampled just outside and just inside the box, clear of antialiased edges.
const GAP = 2
const BAND = 3

const bandOf = (box: Box, side: Side, offset: number): Box => {
  if (side === 'top') return { x: box.x + GAP, y: box.y - offset - BAND, w: box.w - 2 * GAP, h: BAND }

  if (side === 'bottom') return { x: box.x + GAP, y: box.y + box.h + offset, w: box.w - 2 * GAP, h: BAND }

  if (side === 'left') return { x: box.x - offset - BAND, y: box.y + GAP, w: BAND, h: box.h - 2 * GAP }


  return { x: box.x + box.w + offset, y: box.y + GAP, w: BAND, h: box.h - 2 * GAP }
}

const pixelsIn = (image: Image, band: Box) => {
  const pixels: Rgb[] = []

  for (let y = Math.max(0, Math.floor(band.y)); y < Math.min(image.height, Math.ceil(band.y + band.h)); y += 1) {
    for (let x = Math.max(0, Math.floor(band.x)); x < Math.min(image.width, Math.ceil(band.x + band.w)); x += 1) {
      const offset = (y * image.width + x) * 4

      pixels.push({ r: image.data[offset] ?? 0, g: image.data[offset + 1] ?? 0, b: image.data[offset + 2] ?? 0 })
    }
  }

  return pixels
}

const medianOf = (pixels: Rgb[]) => pixels.toSorted((first, second) => luminance(first) - luminance(second))[Math.floor(pixels.length / 2)] ?? null

const SIDES: Side[] = ['top', 'right', 'bottom', 'left']

const borderReading = (image: Image, box: Box, border: Border): EdgeReading | null => {
  const around = medianOf(pixelsIn(image, bandOf(box, border.side, GAP)))

  if (around === null || border.width < 1 || border.color.a <= 0) return null


  const edge = blend(border.color, around)

  return { ratio: contrastRatio(edge, around), by: 'border', edge, around, side: border.side }
}

const fillReading = (image: Image, box: Box, inset: number): EdgeReading | null => {
  const inner = { x: box.x + inset, y: box.y + inset, w: box.w - 2 * inset, h: box.h - 2 * inset }
  const inside = medianOf(SIDES.flatMap((side) => pixelsIn(image, bandOf(inner, side, -BAND - GAP))))
  const around = medianOf(SIDES.flatMap((side) => pixelsIn(image, bandOf(box, side, GAP))))

  if (inside === null || around === null) return null


  return { ratio: contrastRatio(inside, around), by: 'fill', edge: inside, around, side: null }
}

// The best of the four borders and the fill: one of them showing the field at 3:1 is enough.
export const readEdge = (image: Image, box: Box, borders: Border[]): EdgeReading => {
  const widest = Math.max(0, ...borders.map((border) => border.width))
  const readings = [...borders.map((border) => borderReading(image, box, border)), fillReading(image, box, widest)].filter((reading) => reading !== null)
  const [best] = readings.toSorted((first, second) => second.ratio - first.ratio)

  return best ?? { ratio: 1, by: 'none', edge: { r: 0, g: 0, b: 0 }, around: { r: 0, g: 0, b: 0 }, side: null }
}
