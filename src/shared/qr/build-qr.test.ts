import { expect, test } from 'bun:test'

import { buildQr } from './build-qr'

const draw = (text: string) => {
  return buildQr(text).map((row) => row.map((isDark) => (isDark ? '#' : '.')).join(''))
}

test('a short text takes the smallest code, with its three corners', () => {
  const rows = draw('NELCOTA')

  expect(rows).toHaveLength(21)
  expect(rows[0]?.slice(0, 8)).toBe('#######.')
  expect(rows[3]?.slice(0, 7)).toBe('#.###.#')
  expect(rows[0]?.slice(-7)).toBe('#######')
  expect(rows[20]?.slice(0, 7)).toBe('#######')
})

test('a longer text grows the code, and one too long is refused', () => {
  expect(draw('a'.repeat(120))).toHaveLength(45)
  expect(() => draw('a'.repeat(2000))).toThrow('too long')
})
