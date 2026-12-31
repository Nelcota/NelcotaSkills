import { expect, test } from 'bun:test'

import { maskDay, readTypedDay, writeDay } from './typed-day'

test('a date is masked while it is typed', () => {
  expect(maskDay('1')).toBe('1')
  expect(maskDay('1812')).toBe('18/12')
  expect(maskDay('181220269')).toBe('18/12/2026')
})

test('only a whole day that exists is read', () => {
  expect(readTypedDay('18/12/2026')).toBe('2026-12-18')
  expect(readTypedDay('18/12/20')).toBeNull()
  expect(readTypedDay('31/02/2026')).toBeNull()
  expect(readTypedDay('10/13/2026')).toBeNull()
  expect(writeDay('2026-12-18')).toBe('18/12/2026')
})
