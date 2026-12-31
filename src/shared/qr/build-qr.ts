import { buildBits, findVersion } from './codewords'

/** Where is dark. Null is a place still free for data. */
type Grid = (boolean | null)[][]

const FINDER_REACH = 4

const put = (grid: Grid, row: number, column: number, isDark: boolean) => {
  const line = grid[row]

  if (line?.[column] !== undefined) line[column] = isDark
}

const isFree = (grid: Grid, row: number, column: number) => grid[row]?.[column] === null

const drawFinder = (grid: Grid, row: number, column: number) => {
  for (let y = -FINDER_REACH; y <= FINDER_REACH; y += 1) {
    for (let x = -FINDER_REACH; x <= FINDER_REACH; x += 1) {
      const distance = Math.max(Math.abs(x), Math.abs(y))

      put(grid, row + y, column + x, distance !== 2 && distance !== FINDER_REACH)
    }
  }
}

const drawMark = (grid: Grid, row: number, column: number) => {
  for (let y = -2; y <= 2; y += 1) {
    for (let x = -2; x <= 2; x += 1) {
      put(grid, row + y, column + x, Math.max(Math.abs(x), Math.abs(y)) !== 1)
    }
  }
}

const findMarks = (version: number) => {
  if (version === 1) return []

  const size = version * 4 + 17
  const count = Math.floor(version / 7) + 2
  const step = Math.floor((version * 4 + count * 2 + 1) / (count * 2 - 2)) * 2

  return [6, ...Array.from({ length: count - 1 }, (_, index) => size - 7 - index * step)]
}

/** Three of the corners already have a bigger square. */
const isUnderFinder = (row: number, column: number, far: number) => {
  if (row === 6) return column === 6 || column === far

  return row === far && column === 6
}

const drawMarks = (grid: Grid, version: number) => {
  const places = findMarks(version)
  const far = grid.length - 7
  const pairs = places.flatMap((row) => places.map((column) => [row, column] as const))

  for (const [row, column] of pairs) {
    if (!isUnderFinder(row, column, far)) drawMark(grid, row, column)
  }
}

const drawTiming = (grid: Grid) => {
  for (let index = 0; index < grid.length; index += 1) {
    put(grid, 6, index, index % 2 === 0)
    put(grid, index, 6, index % 2 === 0)
  }
}

const withRest = (value: number, length: number, divisor: number) => {
  const degree = divisor.toString(2).length - 1
  let rest = value

  for (let turn = 0; turn < degree; turn += 1) {
    rest = (rest << 1) ^ ((rest >>> (degree - 1)) * divisor)
  }

  return { bits: (value << degree) | rest, length: length + degree }
}

/** Where each bit of the format goes beside the first corner: around it, past the dotted lines. */
const placeOfFormat = (index: number) => {
  if (index < 6) return [index, 8] as const

  if (index < 8) return [index + 1, 8] as const

  return [8, index === 8 ? 7 : 14 - index] as const
}

/** Level M and the mask, twice, so that one of them is always readable. */
const drawFormat = (grid: Grid, mask: number) => {
  const size = grid.length
  const bits = withRest(mask, 5, 0x537).bits ^ 0x5412

  for (let index = 0; index < 15; index += 1) {
    const isDark = ((bits >>> index) & 1) === 1
    const isAside = index < 8

    const [row, column] = placeOfFormat(index)

    put(grid, row, column, isDark)
    put(grid, isAside ? 8 : size - 15 + index, isAside ? size - 1 - index : 8, isDark)
  }

  put(grid, size - 8, 8, true)
}

const drawVersion = (grid: Grid, version: number) => {
  if (version < 7) return

  const { bits } = withRest(version, 6, 0x1f25)

  for (let index = 0; index < 18; index += 1) {
    const isDark = ((bits >>> index) & 1) === 1
    const far = grid.length - 11 + (index % 3)
    const near = Math.floor(index / 3)

    put(grid, near, far, isDark)
    put(grid, far, near, isDark)
  }
}

/** The free places in the order they are filled: two columns at a time, up and down. */
const listPlaces = (grid: Grid) => {
  const size = grid.length
  const places: [number, number][] = []

  for (let right = size - 1; right >= 1; right -= 2) {
    const column = right <= 6 ? right - 1 : right
    const isUp = ((column + 1) & 2) === 0

    for (let step = 0; step < size; step += 1) {
      const row = isUp ? size - 1 - step : step

      if (isFree(grid, row, column)) places.push([row, column])

      if (isFree(grid, row, column - 1)) places.push([row, column - 1])
    }
  }

  return places
}

const MASKS = [
  (row: number, column: number) => (row + column) % 2 === 0,
  (row: number) => row % 2 === 0,
  (_: number, column: number) => column % 3 === 0,
  (row: number, column: number) => (row + column) % 3 === 0,
] as const

const RUN = 5

/** Long runs of one color and big squares are what cameras stumble on. */
const countTrouble = (grid: Grid) => {
  const lines = [...grid, ...grid.map((_, column) => grid.map((row) => row[column] ?? false))]
  let trouble = 0

  for (const line of lines) {
    const text = line.map((isDark) => (isDark === true ? '1' : '0')).join('')

    for (const [run] of text.matchAll(/1+|0+/g)) trouble += Math.max(0, run.length - RUN + 3)

    trouble += 40 * [...text.matchAll(/(?=10111010000|00001011101)/g)].length
  }

  return trouble
}

const draw = (version: number, bits: readonly number[], mask: number) => {
  const size = version * 4 + 17
  const grid: Grid = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => null),
  )
  const covers = MASKS[mask] ?? MASKS[0]

  drawTiming(grid)
  drawFinder(grid, 3, 3)
  drawFinder(grid, 3, size - 4)
  drawFinder(grid, size - 4, 3)
  drawMarks(grid, version)
  drawFormat(grid, mask)
  drawVersion(grid, version)

  for (const [index, [row, column]] of listPlaces(grid).entries()) {
    put(grid, row, column, (bits[index] === 1) !== covers(row, column))
  }

  return grid
}

/** A QR code that any camera reads: rows of dark and light places. */
export const buildQr = (text: string): boolean[][] => {
  const bytes = new TextEncoder().encode(text)
  const version = findVersion(bytes.length)
  const bits = buildBits(bytes, version)
  const drawings = MASKS.map((_, mask) => draw(version, bits, mask))
  const [best] = drawings.toSorted((a, b) => countTrouble(a) - countTrouble(b))

  return (best ?? []).map((row) => row.map((isDark) => isDark === true))
}
