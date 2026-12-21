import { expect, test } from 'bun:test'
import { deflateSync } from 'node:zlib'

import {
  blend,
  contrastRatio,
  fromHex,
  isLargeText,
  shownRatio,
  textNeed,
  toHex,
  type Rgb,
} from '#skills/nelcota-contrast/scripts/color/color.ts'
import { readEdge } from '#skills/nelcota-contrast/scripts/color/edge.ts'
import {
  inkOf,
  readSamples,
  samplesForColor,
  samplesFromPixels,
} from '#skills/nelcota-contrast/scripts/color/measure.ts'
import { decodePng, type Image } from '#skills/nelcota-contrast/scripts/color/png.ts'
import { nearestPassing, scrimFor } from '#skills/nelcota-contrast/scripts/color/suggest.ts'

const hex = (text: string): Rgb => {
  const color = fromHex(text)

  if (color === null) throw new Error(`bad hex ${text}`)

  return color
}

test('contrast ratios match the WCAG reference values', () => {
  expect(contrastRatio(hex('#000000'), hex('#ffffff'))).toBeCloseTo(21, 5)
  expect(contrastRatio(hex('#777777'), hex('#ffffff'))).toBeCloseTo(4.478, 3)
  expect(contrastRatio(hex('#767676'), hex('#ffffff'))).toBeCloseTo(4.542, 3)
  expect(contrastRatio(hex('#ffffff'), hex('#ffffff'))).toBe(1)
})

test('a ratio is cut, never rounded up, so 4.499 never shows as a pass', () => {
  expect(shownRatio(4.499)).toBe(4.49)
  expect(shownRatio(4.478)).toBe(4.47)
  expect(shownRatio(3)).toBe(3)
})

test('large text is 24px, or 18.66px bold, and needs less', () => {
  expect(isLargeText(24, 400)).toBe(true)
  expect(isLargeText(18.66, 700)).toBe(true)
  expect(isLargeText(18.66, 600)).toBe(false)
  expect(textNeed(16, 400, 'aa')).toBe(4.5)
  expect(textNeed(32, 300, 'aa')).toBe(3)
  expect(textNeed(16, 400, 'aaa')).toBe(7)
  expect(textNeed(32, 300, 'aaa')).toBe(4.5)
})

test('alpha composites over the color below', () => {
  expect(toHex(blend({ r: 0, g: 0, b: 0, a: 0.5 }, hex('#ffffff')))).toBe('#808080')
  expect(toHex(blend({ ...hex('#ff0000'), a: 1 }, hex('#00ff00')))).toBe('#ff0000')
})

test('the nearest passing color passes on every background and keeps the hue', () => {
  const backgrounds = [hex('#ffffff'), hex('#f4f4f5')]
  const color = nearestPassing(hex('#60a5fa'), backgrounds, 4.5)

  if (color === null) throw new Error('no color found')

  for (const background of backgrounds) {
    expect(contrastRatio(color, background)).toBeGreaterThanOrEqual(4.5)
  }

  // Still a blue: more blue than red or green.
  expect(color.b).toBeGreaterThan(color.r)
  expect(color.b).toBeGreaterThan(color.g)
})

test('a color that already passes stays where it is, give or take the margin', () => {
  const color = nearestPassing(hex('#18181b'), [hex('#ffffff')], 4.5)

  expect(color).not.toBeNull()
  expect(contrastRatio(color ?? hex('#ffffff'), hex('#ffffff'))).toBeGreaterThan(15)
})

test('light text over a bright image gets the lightest dark scrim that lifts its worst tenth', () => {
  const sky = Array.from({ length: 90 }, () => hex('#1e3a8a'))
  const sand = Array.from({ length: 30 }, () => hex('#f2efe6'))
  const scrim = scrimFor(hex('#ffffff'), [...sky, ...sand], 4.5)

  expect(scrim?.color).toBe('black')
  expect(scrim?.alpha).toBeGreaterThan(0.5)
  expect(scrim?.alpha).toBeLessThan(1)
})

// A PNG writer for the tests: RGBA rows, each with the given filter (bytes already filtered as PNG expects).
const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n

  for (let k = 0; k < 8; k += 1) c = (c & 1) === 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1

  return c >>> 0
})

const crc = (bytes: Buffer) => {
  let c = 0xffffffff

  for (const byte of bytes) c = (crcTable[(c ^ byte) & 0xff] ?? 0) ^ (c >>> 8)

  return (c ^ 0xffffffff) >>> 0
}

const chunk = (type: string, body: Buffer) => {
  const length = Buffer.alloc(4)
  const sum = Buffer.alloc(4)
  const typed = Buffer.concat([Buffer.from(type, 'latin1'), body])

  length.writeUInt32BE(body.length)
  sum.writeUInt32BE(crc(typed))

  return Buffer.concat([length, typed, sum])
}

const encodePng = (width: number, rows: Buffer[], channels: 3 | 4) => {
  const header = Buffer.alloc(13)

  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(rows.length, 4)
  header.writeUInt8(8, 8)
  header.writeUInt8(channels === 4 ? 6 : 2, 9)

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.concat(rows))),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

test('decodes RGB and RGBA PNGs and undoes every row filter', () => {
  // Two pixels a row. Row 0 unfiltered, row 1 "sub", row 2 "up", row 3 "average", row 4 "paeth".
  const rows = [
    Buffer.from([0, 10, 20, 30, 40, 50, 60]),
    Buffer.from([1, 10, 20, 30, 30, 30, 30]),
    Buffer.from([2, 0, 0, 0, 0, 0, 0]),
    Buffer.from([3, 5, 10, 15, 15, 15, 15]),
    Buffer.from([4, 0, 0, 0, 0, 0, 0]),
  ]
  const image = decodePng(encodePng(2, rows, 3))

  expect(image.width).toBe(2)
  expect(image.height).toBe(5)
  expect([...image.data.subarray(0, 8)]).toEqual([10, 20, 30, 255, 40, 50, 60, 255])
  expect([...image.data.subarray(8, 16)]).toEqual([10, 20, 30, 255, 40, 50, 60, 255])
  expect([...image.data.subarray(16, 24)]).toEqual([10, 20, 30, 255, 40, 50, 60, 255])
  expect([...image.data.subarray(24, 32)]).toEqual([10, 20, 30, 255, 40, 50, 60, 255])
  expect([...image.data.subarray(32, 40)]).toEqual([10, 20, 30, 255, 40, 50, 60, 255])

  const rgba = decodePng(encodePng(1, [Buffer.from([0, 1, 2, 3, 4])], 4))

  expect([...rgba.data]).toEqual([1, 2, 3, 4])
  expect(() => decodePng(Buffer.from('not a png'))).toThrow('not a PNG')
})

const solid = (width: number, height: number, color: Rgb): Image => {
  const data = new Uint8Array(width * height * 4)

  for (let index = 0; index < width * height; index += 1) {
    data.set([color.r, color.g, color.b, 255], index * 4)
  }

  return { width, height, data }
}

const paint = (
  image: Image,
  box: { x: number; y: number; w: number; h: number },
  color: Rgb,
) => {
  for (let y = box.y; y < box.y + box.h; y += 1) {
    for (let x = box.x; x < box.x + box.w; x += 1) {
      image.data.set([color.r, color.g, color.b, 255], (y * image.width + x) * 4)
    }
  }
}

test('ink is where the two captures differ, judged against the bare pixel under it', () => {
  const bare = solid(20, 10, hex('#ffffff'))
  const drawn = solid(20, 10, hex('#ffffff'))

  paint(drawn, { x: 2, y: 2, w: 6, h: 4 }, hex('#777777'))

  const inks = inkOf(drawn, bare, { x: 0, y: 0, w: 20, h: 10 })
  const reading = readSamples(samplesForColor(inks, { ...hex('#777777'), a: 1 }), 4.5)

  expect(inks).toHaveLength(24)
  expect(reading?.varied).toBe(false)
  expect(reading?.worst).toBeCloseTo(4.478, 3)
  expect(reading?.below).toBe(1)
})

test('text over two backgrounds is varied, and its worst tenth is the light side', () => {
  const bare = solid(20, 2, hex('#0b1f3a'))

  paint(bare, { x: 14, y: 0, w: 6, h: 2 }, hex('#f2efe6'))

  const drawn = solid(20, 2, hex('#ffffff'))
  const reading = readSamples(
    samplesForColor(
      inkOf(drawn, bare, { x: 0, y: 0, w: 20, h: 2 }).filter((ink) => ink.strength > 0),
      { ...hex('#ffffff'), a: 1 },
    ),
    4.5,
  )

  expect(reading?.varied).toBe(true)
  expect(reading?.worst).toBeLessThan(1.2)
  expect(reading?.median).toBeGreaterThan(10)
  expect(toHex(reading?.lightest ?? hex('#000000'))).toBe('#f2efe6')
})

test('icons and gradient text are read from the cores of their pixels', () => {
  const bare = solid(10, 10, hex('#ffffff'))
  const drawn = solid(10, 10, hex('#ffffff'))

  paint(drawn, { x: 1, y: 1, w: 8, h: 8 }, hex('#eeeeee'))
  paint(drawn, { x: 4, y: 4, w: 2, h: 2 }, hex('#d4d4d8'))

  const samples = samplesFromPixels(inkOf(drawn, bare, { x: 0, y: 0, w: 10, h: 10 }))

  expect(samples.ratios.length).toBe(16)
  expect(Math.max(...samples.ratios)).toBeCloseTo(
    contrastRatio(hex('#d4d4d8'), hex('#ffffff')),
    3,
  )
})

test('a field shows its edge by the better of its border and its fill', () => {
  const page = solid(60, 40, hex('#ffffff'))
  const box = { x: 10, y: 10, w: 40, h: 20 }
  const hairline = readEdge(page, box, [
    { side: 'bottom', width: 1, color: { ...hex('#e4e4e7'), a: 1 } },
  ])

  expect(hairline.by).toBe('border')
  expect(hairline.ratio).toBeLessThan(3)

  paint(page, box, hex('#52525b'))

  const filled = readEdge(page, box, [])

  expect(filled.by).toBe('fill')
  expect(filled.ratio).toBeGreaterThan(3)
})
