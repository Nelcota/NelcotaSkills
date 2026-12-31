// The arithmetic behind the corrections of a QR code: numbers of one byte where adding is XOR.

const FIELD = 0x11d

const multiply = (x: number, y: number) => {
  let product = 0

  for (let bit = 7; bit >= 0; bit -= 1) {
    product = (product << 1) ^ ((product >>> 7) * FIELD)
    product ^= ((y >>> bit) & 1) * x
  }

  return product
}

const buildDivisor = (degree: number) => {
  const divisor = Array.from({ length: degree }, (_, index) => Number(index === degree - 1))
  let root = 1

  for (let turn = 0; turn < degree; turn += 1) {
    for (let index = 0; index < degree; index += 1) {
      divisor[index] = multiply(divisor[index] ?? 0, root) ^ (divisor[index + 1] ?? 0)
    }

    root = multiply(root, 2)
  }

  return divisor
}

/** The bytes that let a camera read the code even with a part of it dirty. */
export const buildCorrection = (data: readonly number[], degree: number) => {
  const divisor = buildDivisor(degree)
  let rest = divisor.map((): number => 0)

  for (const byte of data) {
    const factor = byte ^ (rest[0] ?? 0)

    rest = [...rest.slice(1), 0].map((value, index) => {
      return value ^ multiply(divisor[index] ?? 0, factor)
    })
  }

  return rest
}
