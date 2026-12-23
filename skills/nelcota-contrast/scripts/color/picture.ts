// Whether a picture can be told from what is behind it. Four captures of the same place: with the picture, without
// it, painted all black and painted all white. The last two differ exactly where the picture is, so a black logo
// on a black page is still found. Each piece of the picture (a letter, a wheel) then has to show in one of two
// ways: its outline against what is behind it, or its own insides, as a photo or a code on a white plate does.

import { contrastRatio, luminance, ratioOfLuminance, type Rgb } from './color.ts'
import type { Box } from './measure.ts'
import type { Image } from './png.ts'

export type Looks = { real: Image; hidden: Image; black: Image; white: Image }

// ratio: what the pieces that are hardest to see get, or the whole picture when nothing is. lost: the share under the need.
export type PictureReading = { ratio: number; lost: number; ink: Rgb; under: Rgb }

const FULL = 255
const CHANNELS = 3
// Under this the picture is not there: an empty canvas, an image still loading.
const MIN_COVER = 0.1
// A pixel is part of the picture at this share of its strongest cover; the rest is a soft edge or a shadow.
const SOLID = 0.75
const MIN_PIECE = 6
// A channel sum over this is another color, not noise.
const MOVED = 30
// A picture that fills its middle and has something in it is a photo, however dark: it stands on its own.
const FILLED = 0.97
const HOLDS_SOMETHING = 1.5
// Fewer pixels than this under the need are a detail, not the picture.
const LOST_SHARE = 0.25
const OUTLINE_SHARE = 0.75
const TRIM = 0.02
const MIDDLE = 0.5

type Grid = { left: number; top: number; width: number; height: number }

type Shape = { grid: Grid; cover: Float32Array; solid: Uint8Array; strongest: number }

const pixel = (image: Image, offset: number): Rgb => ({ r: image.data[offset] ?? 0, g: image.data[offset + 1] ?? 0, b: image.data[offset + 2] ?? 0 })

const gridOf = (box: Box, image: Image): Grid => {
  const left = Math.max(0, Math.floor(box.x))
  const top = Math.max(0, Math.floor(box.y))

  return { left, top, width: Math.max(0, Math.min(image.width, Math.ceil(box.x + box.w)) - left), height: Math.max(0, Math.min(image.height, Math.ceil(box.y + box.h)) - top) }
}

const offsetOf = (grid: Grid, index: number, image: Image) => ((grid.top + Math.floor(index / grid.width)) * image.width + grid.left + (index % grid.width)) * 4

const coverAt = (looks: Looks, offset: number) => {
  let difference = 0

  for (let channel = 0; channel < CHANNELS; channel += 1) difference += Math.abs((looks.white.data[offset + channel] ?? 0) - (looks.black.data[offset + channel] ?? 0))

  return difference / (CHANNELS * FULL)
}

const shapeOf = (looks: Looks, box: Box): Shape | null => {
  const grid = gridOf(box, looks.real)
  const cover = Float32Array.from({ length: grid.width * grid.height }, (_, index) => coverAt(looks, offsetOf(grid, index, looks.real)))
  const strongest = cover.reduce((most, value) => Math.max(most, value), 0)

  return strongest < MIN_COVER ? null : { grid, cover, solid: Uint8Array.from(cover, (value) => (value >= strongest * SOLID ? 1 : 0)), strongest }
}

const isSolid = ({ grid, solid }: Shape, x: number, y: number) => x >= 0 && y >= 0 && x < grid.width && y < grid.height && solid[y * grid.width + x] === 1

const AROUND = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => ({ dx, dy }))).filter(({ dx, dy }) => dx !== 0 || dy !== 0)

// Pixels that touch, corners included, make one piece.
const pieceFrom = (shape: Shape, start: number, seen: Uint8Array) => {
  const { width } = shape.grid
  const piece = [start]

  seen[start] = 1

  for (let at = 0; at < piece.length; at += 1) {
    const index = piece[at] ?? 0
    const [x, y] = [index % width, Math.floor(index / width)]

    for (const { dx, dy } of AROUND) {
      const next = (y + dy) * width + x + dx

      if (!isSolid(shape, x + dx, y + dy) || seen[next] === 1) continue

      seen[next] = 1
      piece.push(next)
    }
  }

  return piece
}

const piecesOf = (shape: Shape) => {
  const seen = new Uint8Array(shape.solid.length)
  const pieces: number[][] = []

  for (let index = 0; index < shape.solid.length; index += 1) {
    if (shape.solid[index] !== 1 || seen[index] === 1) continue

    const piece = pieceFrom(shape, index, seen)

    if (piece.length >= MIN_PIECE) pieces.push(piece)
  }

  return pieces
}

// The share of the ellipse inside the box that the picture covers: a round avatar fills it, a logo does not.
const filledShare = ({ grid: { width, height }, solid }: Shape) => {
  let [inside, filled] = [0, 0]

  for (let index = 0; index < solid.length; index += 1) {
    const x = (index % width) + MIDDLE - width / 2
    const y = Math.floor(index / width) + MIDDLE - height / 2

    if ((x / (width / 2)) ** 2 + (y / (height / 2)) ** 2 > 1) continue

    inside += 1
    filled += solid[index] ?? 0
  }

  return inside === 0 ? 0 : filled / inside
}

const at = (sorted: number[], share: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0

const ascending = (values: number[]) => values.toSorted((first, second) => first - second)

// How far apart the darkest and the lightest of these pixels are.
const spread = (levels: number[]) => {
  const sorted = ascending(levels)

  return ratioOfLuminance(at(sorted, TRIM), at(sorted, 1 - TRIM))
}

type Sample = { ink: Rgb; under: Rgb }

// A soft pixel shows part of what is behind it: this is the color it has at the picture's full strength.
const sampleAt = (looks: Looks, shape: Shape, index: number): Sample => {
  const offset = offsetOf(shape.grid, index, looks.real)
  const [seen, under] = [pixel(looks.real, offset), pixel(looks.hidden, offset)]
  const lift = shape.strongest / Math.max(shape.cover[index] ?? 1, MIN_COVER)

  const full = (now: number, behind: number) => Math.min(FULL, Math.max(0, behind + (now - behind) * lift))

  return { ink: { r: full(seen.r, under.r), g: full(seen.g, under.g), b: full(seen.b, under.b) }, under }
}

const isEdge = (shape: Shape, index: number) => {
  const { width } = shape.grid

  return AROUND.some(({ dx, dy }) => !isSolid(shape, (index % width) + dx, Math.floor(index / width) + dy))
}

type Piece = { size: number; ratio: number; samples: Sample[] }

const readPiece = (looks: Looks, shape: Shape, piece: number[]): Piece => {
  const samples = piece.map((index) => sampleAt(looks, shape, index))
  const outline = samples.filter((_, order) => isEdge(shape, piece[order] ?? 0)).map(({ ink, under }) => contrastRatio(ink, under))
  const inside = spread(samples.map(({ ink }) => luminance(ink)))

  return { size: piece.length, ratio: Math.max(at(ascending(outline), OUTLINE_SHARE), inside), samples }
}

const middleOf = (colors: Rgb[]) => colors.toSorted((first, second) => luminance(first) - luminance(second))[Math.floor(colors.length / 2)] ?? { r: 0, g: 0, b: 0 }

// Half of the picture, by size, does worse than this piece.
const middlePiece = (pieces: Piece[]) => {
  const sorted = pieces.toSorted((first, second) => first.ratio - second.ratio)
  const half = sorted.reduce((sum, piece) => sum + piece.size, 0) / 2
  let passed = 0

  return sorted.find((piece) => {
    passed += piece.size

    return passed >= half
  })
}

const sizeOf = (pieces: Piece[]) => pieces.reduce((sum, piece) => sum + piece.size, 0)

// Whether two captures of the same place show the same thing.
export const isStill = (first: Image, second: Image, box: Box) => {
  const grid = gridOf(box, first)
  let changed = 0

  for (let index = 0; index < grid.width * grid.height; index += 1) {
    const offset = offsetOf(grid, index, first)
    const [before, after] = [pixel(first, offset), pixel(second, offset)]

    if (Math.abs(before.r - after.r) + Math.abs(before.g - after.g) + Math.abs(before.b - after.b) > MOVED) changed += 1
  }

  return changed <= MIN_PIECE
}

export const readPicture = (looks: Looks, box: Box, need: number): PictureReading | null => {
  const shape = shapeOf(looks, box)

  if (shape === null) return null


  const pieces = piecesOf(shape).map((piece) => readPiece(looks, shape, piece))
  const faint = pieces.filter((piece) => piece.ratio < need)
  const lost = sizeOf(faint) / Math.max(1, sizeOf(pieces))
  const shown = lost < LOST_SHARE ? pieces : faint
  const middle = middlePiece(shown)

  if (middle === undefined) return null


  const isPhoto = filledShare(shape) >= FILLED && spread(pieces.flatMap((piece) => piece.samples.map(({ ink }) => luminance(ink)))) >= HOLDS_SOMETHING
  const samples = shown.flatMap((piece) => piece.samples)

  return { ratio: isPhoto ? Math.max(need, middle.ratio) : middle.ratio, lost: isPhoto || lost < LOST_SHARE ? 0 : lost, ink: middleOf(samples.map(({ ink }) => ink)), under: middleOf(samples.map(({ under }) => under)) }
}
