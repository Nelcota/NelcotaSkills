// Reads the PNG screenshots Chrome sends: 8 bits per channel, RGB or RGBA, not interlaced. No dependency:
// node:zlib inflates the data and the five PNG row filters are undone here.

import { inflateSync } from 'node:zlib'

export type Image = { width: number; height: number; data: Uint8Array }

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10]
const CHANNELS: Record<number, number> = { 2: 3, 6: 4 }

type Header = { width: number; height: number; channels: number }

const readHeader = (chunk: Buffer): Header => {
  const depth = chunk.readUInt8(8)
  const channels = CHANNELS[chunk.readUInt8(9)]
  const interlaced = chunk.readUInt8(12) !== 0

  if (depth !== 8 || channels === undefined || interlaced) throw new Error('unsupported PNG: needs 8-bit RGB or RGBA, not interlaced')


  return { width: chunk.readUInt32BE(0), height: chunk.readUInt32BE(4), channels }
}

const readChunks = (file: Buffer) => {
  const parts: Buffer[] = []
  let header: Header | null = null

  for (let offset = SIGNATURE.length; offset < file.length; ) {
    const length = file.readUInt32BE(offset)
    const type = file.toString('latin1', offset + 4, offset + 8)
    const body = file.subarray(offset + 8, offset + 8 + length)

    if (type === 'IHDR') header = readHeader(body)

    if (type === 'IDAT') parts.push(body)

    offset += length + 12
  }

  if (header === null) throw new Error('PNG has no header')


  return { header, data: inflateSync(Buffer.concat(parts)) }
}

const paeth = (left: number, up: number, upLeft: number) => {
  const estimate = left + up - upLeft
  const toLeft = Math.abs(estimate - left)
  const toUp = Math.abs(estimate - up)
  const toUpLeft = Math.abs(estimate - upLeft)

  if (toLeft <= toUp && toLeft <= toUpLeft) return left

  return toUp <= toUpLeft ? up : upLeft
}

type Row = { filter: number; raw: Uint8Array; previous: Uint8Array; bpp: number }

type Near = { left: number; up: number; upLeft: number }

// The five PNG filters, by number: none, sub, up, average, paeth.
const PREDICTORS: Array<(near: Near) => number> = [
  () => 0,
  (near) => near.left,
  (near) => near.up,
  (near) => Math.floor((near.left + near.up) / 2),
  (near) => paeth(near.left, near.up, near.upLeft),
]

const predict = (row: Row, out: Uint8Array, index: number) => {
  const hasLeft = index >= row.bpp
  const near = { left: hasLeft ? (out[index - row.bpp] ?? 0) : 0, up: row.previous[index] ?? 0, upLeft: hasLeft ? (row.previous[index - row.bpp] ?? 0) : 0 }

  return (PREDICTORS[row.filter] ?? PREDICTORS[0] ?? (() => 0))(near)
}

const unfilterRow = (row: Row) => {
  const out = new Uint8Array(row.raw.length)

  for (let index = 0; index < row.raw.length; index += 1) out[index] = ((row.raw[index] ?? 0) + predict(row, out, index)) & 0xff

  return out
}

// Every image comes back as RGBA, so the code that reads pixels has one layout to handle.
const toRgba = (row: Uint8Array, channels: number) => {
  if (channels === 4) return row


  const out = new Uint8Array((row.length / 3) * 4)

  for (let pixel = 0; pixel < row.length / 3; pixel += 1) {
    out.set(row.subarray(pixel * 3, pixel * 3 + 3), pixel * 4)
    out[pixel * 4 + 3] = 255
  }

  return out
}

export const decodePng = (file: Buffer): Image => {
  if (!SIGNATURE.every((byte, index) => file[index] === byte)) throw new Error('not a PNG')


  const { header, data } = readChunks(file)
  const stride = header.width * header.channels
  const pixels = new Uint8Array(header.width * header.height * 4)
  let previous = new Uint8Array(stride)

  for (let y = 0; y < header.height; y += 1) {
    const start = y * (stride + 1)
    const row = unfilterRow({ filter: data[start] ?? 0, raw: data.subarray(start + 1, start + 1 + stride), previous, bpp: header.channels })

    pixels.set(toRgba(row, header.channels), y * header.width * 4)
    previous = row
  }

  return { width: header.width, height: header.height, data: pixels }
}
