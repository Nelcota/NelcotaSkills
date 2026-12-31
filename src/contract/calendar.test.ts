import { expect, test } from 'bun:test'

import { addDays, addPeriod } from './calendar.ts'

test('days cross months and years', () => {
  expect(addDays('2026-12-28', 7)).toBe('2027-01-04')
  expect(addDays('2027-03-01', -1)).toBe('2027-02-28')
})

test('a period ends on the same day, or on the last day of a shorter month', () => {
  expect(addPeriod('2026-12-28', 'monthly')).toBe('2027-01-28')
  expect(addPeriod('2027-01-31', 'monthly')).toBe('2027-02-28')
  expect(addPeriod('2028-01-31', 'monthly')).toBe('2028-02-29')
  expect(addPeriod('2027-05-31', 'monthly')).toBe('2027-06-30')
  expect(addPeriod('2026-12-28', 'yearly')).toBe('2027-12-28')
  expect(addPeriod('2028-02-29', 'yearly')).toBe('2029-02-28')
})

test('a plan that began on the 31st goes back to it after a shorter month', () => {
  expect(addPeriod('2027-01-31', 'monthly', '2026-12-31')).toBe('2027-02-28')
  expect(addPeriod('2027-02-28', 'monthly', '2026-12-31')).toBe('2027-03-31')
  expect(addPeriod('2029-02-28', 'yearly', '2028-02-29')).toBe('2030-02-28')
  expect(addPeriod('2031-02-28', 'yearly', '2028-02-29')).toBe('2032-02-29')
})
