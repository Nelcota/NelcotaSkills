import { expect, test } from 'bun:test'

import { formatDay } from './format-day'

test('a day reads as people write it, without a leading zero', () => {
  expect(formatDay('2026-12-24')).toBe('24 dez 2026')
  expect(formatDay('2027-01-05')).toBe('5 jan 2027')
})

test('text that is not a day comes back as it is', () => {
  expect(formatDay('hoje')).toBe('hoje')
  expect(formatDay('2026-13-01')).toBe('2026-13-01')
})
