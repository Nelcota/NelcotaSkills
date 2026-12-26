import { expect, test } from 'bun:test'

import { nextTabIndex } from './next-tab-index'

test('arrow keys move between tabs and wrap around the ends', () => {
  expect(nextTabIndex(0, 'ArrowRight', 4)).toBe(1)
  expect(nextTabIndex(3, 'ArrowRight', 4)).toBe(0)
  expect(nextTabIndex(0, 'ArrowLeft', 4)).toBe(3)
  expect(nextTabIndex(1, 'ArrowDown', 3)).toBe(2)
  expect(nextTabIndex(0, 'ArrowUp', 3)).toBe(2)
})

test('Home and End jump to the first and last tab', () => {
  expect(nextTabIndex(2, 'Home', 4)).toBe(0)
  expect(nextTabIndex(1, 'End', 4)).toBe(3)
})

test('other keys and an empty row of tabs move nothing', () => {
  expect(nextTabIndex(1, 'Enter', 4)).toBeNull()
  expect(nextTabIndex(0, 'ArrowRight', 0)).toBeNull()
})
