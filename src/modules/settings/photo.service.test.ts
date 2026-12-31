import { expect, test } from 'bun:test'

import { centerOf, checkFile, keepInside, sideOf } from './photo.service'

const WIDE = { width: 400, height: 200 }

test('only a common picture that is not too heavy is taken', () => {
  expect(checkFile({ type: 'image/png', size: 1000 })).toBeNull()
  expect(checkFile({ type: 'image/svg+xml', size: 1000 })).toBe('type')
  expect(checkFile({ type: 'image/jpeg', size: 6 * 1024 * 1024 })).toBe('size')
})

test('the circle never leaves the picture', () => {
  expect(sideOf(WIDE, 1)).toBe(200)
  expect(keepInside(WIDE, { x: 0, y: 0, zoom: 1 })).toEqual({ x: 100, y: 100, zoom: 1 })
  expect(keepInside(WIDE, { x: 390, y: 190, zoom: 2 })).toEqual({ x: 350, y: 150, zoom: 2 })
  expect(keepInside(WIDE, { ...centerOf(WIDE), zoom: 9 }).zoom).toBe(4)
})
