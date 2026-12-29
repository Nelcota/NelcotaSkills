import { expect, test } from 'bun:test'

import { dockScale, dockShift } from './dock.service'

test('the item under the pointer grows the most, and far ones not at all', () => {
  expect(dockScale(0)).toBeCloseTo(1.34)
  expect(dockScale(80)).toBeLessThan(dockScale(0))
  expect(dockScale(80)).toBeGreaterThan(1)
  expect(dockScale(-80)).toBe(dockScale(80))
  expect(dockScale(500)).toBe(1)
})

test('items make room on both sides, and what is under the pointer stays there', () => {
  expect(dockShift(0)).toBe(0)
  expect(dockShift(80)).toBeGreaterThan(0)
  expect(dockShift(-80)).toBeCloseTo(-dockShift(80))
  expect(dockShift(900)).toBeCloseTo(dockShift(190))
})

test('neighbors never overlap, wherever the pointer is', () => {
  const pitch = 84

  for (let pointer = 0; pointer <= pitch; pointer += 7) {
    const middles = [0, pitch, pitch * 2].map((middle) => {
      const distance = middle - pointer

      return { at: middle + dockShift(distance), half: (pitch / 2) * dockScale(distance) }
    })

    middles.slice(1).forEach((item, index) => {
      const previous = middles[index]

      if (previous === undefined) throw new Error('no neighbor')

      expect(item.at - item.half - (previous.at + previous.half)).toBeGreaterThan(-3)
    })
  }
})
