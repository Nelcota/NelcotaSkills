import { expect, test } from 'bun:test'

import { distanceIn, nearestTo, wrapAround } from './home.service'

test('the row always works on the middle copy', () => {
  expect(wrapAround(13, 12)).toEqual({ target: 13, jump: 0 })
  expect(wrapAround(11, 12)).toEqual({ target: 23, jump: 12 })
  expect(wrapAround(24, 12)).toEqual({ target: 12, jump: -12 })
})

test('distance goes around by the shorter side', () => {
  expect(distanceIn(13, 13, 12)).toBe(0)
  expect(distanceIn(12, 23, 12)).toBe(1)
  expect(distanceIn(0, 18, 12)).toBe(6)
  expect(nearestTo([0, 100, 200], 130)).toBe(1)
})
