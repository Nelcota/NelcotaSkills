import { buildCorrection } from './reed-solomon'

// Correction level M: up to 15% of the code may be unreadable. One entry for each version.
const CORRECTION_BYTES = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24] as const
const BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10] as const

const BYTE_MODE = [0, 1, 0, 0]
const PADDING = [0xec, 0x11] as const

/** How many places are left for data once the fixed drawings are out. */
const countPlaces = (version: number) => {
  const all = (16 * version + 128) * version + 64

  if (version === 1) return all

  const marks = Math.floor(version / 7) + 2
  const free = all - ((25 * marks - 10) * marks - 55)

  return version >= 7 ? free - 36 : free
}

const sizesOf = (version: number) => {
  const total = Math.floor(countPlaces(version) / 8)
  const correction = CORRECTION_BYTES[version - 1] ?? 0
  const blocks = BLOCKS[version - 1] ?? 1

  return { total, correction, blocks, data: total - correction * blocks }
}

const toBits = (value: number, length: number) => {
  return Array.from({ length }, (_, index) => (value >>> (length - 1 - index)) & 1)
}

const lengthBits = (version: number) => (version < 10 ? 8 : 16)

/** The smallest version the text fits in. */
export const findVersion = (length: number) => {
  const versions = BLOCKS.map((_, index) => index + 1)
  const version = versions.find((item) => {
    return 4 + lengthBits(item) + length * 8 <= sizesOf(item).data * 8
  })

  if (version === undefined) throw new RangeError('The text is too long for a QR code.')

  return version
}

const packData = (bytes: Uint8Array, version: number) => {
  const { data } = sizesOf(version)
  const bits = [
    ...BYTE_MODE,
    ...toBits(bytes.length, lengthBits(version)),
    ...Array.from(bytes, (byte) => toBits(byte, 8)).flat(),
  ]
  const ended = [...bits, ...toBits(0, Math.min(4, data * 8 - bits.length))]
  const full = [...ended, ...toBits(0, (8 - (ended.length % 8)) % 8)]

  return Array.from({ length: data }, (_, index) => {
    const byte = full.slice(index * 8, index * 8 + 8)

    if (byte.length === 8) return Number.parseInt(byte.join(''), 2)

    return PADDING[(index - full.length / 8) % 2] ?? 0
  })
}

const splitBlocks = (data: readonly number[], version: number) => {
  const { blocks, total, correction } = sizesOf(version)
  const longOnes = total % blocks
  const short = Math.floor(total / blocks) - correction
  let start = 0

  return Array.from({ length: blocks }, (_, index) => {
    const size = short + (index < blocks - longOnes ? 0 : 1)
    const block = data.slice(start, start + size)

    start += size

    return { data: block, correction: buildCorrection(block, correction) }
  })
}

/** One byte of each block at a time, so that a stain spoils a little of all of them. */
const interleave = (parts: readonly (readonly number[])[]) => {
  const longest = Math.max(...parts.map(({ length }) => length))

  return Array.from({ length: longest }, (_, index) => {
    return parts.flatMap((part) => part[index] ?? [])
  }).flat()
}

/** The bits to draw, in order. */
export const buildBits = (bytes: Uint8Array, version: number) => {
  const blocks = splitBlocks(packData(bytes, version), version)
  const codewords = [
    ...interleave(blocks.map(({ data }) => data)),
    ...interleave(blocks.map(({ correction }) => correction)),
  ]

  return codewords.flatMap((codeword) => toBits(codeword, 8))
}
