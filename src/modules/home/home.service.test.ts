import { expect, test } from 'bun:test'

import { mainSide, positionAfterKey, positionAt } from './home.service'

test('the position follows the pointer and stops at the edges', () => {
  const edges = { left: 100, width: 200 }

  expect(positionAt(150, edges)).toBe(25)
  expect(positionAt(20, edges)).toBe(0)
  expect(positionAt(900, edges)).toBe(100)
  expect(positionAt(150, { left: 0, width: 0 })).toBe(0)
})

test('a key that does not move the handle is left to the page', () => {
  expect(positionAfterKey(98, 'ArrowRight')).toBe(100)
  expect(positionAfterKey(50, 'Tab')).toBeNull()
})

test('the caption belongs to the side that fills most of the picture', () => {
  expect(mainSide(80)).toBe('after')
  expect(mainSide(20)).toBe('before')
})
