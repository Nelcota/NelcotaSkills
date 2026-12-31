import { expect, test } from 'bun:test'

import {
  listCells,
  listMonths,
  nameMonth,
  orderPeriod,
  periodOfMonth,
  shiftDay,
  shiftMonth,
} from './calendar.service'

test('a month starts under its own day of the week and always takes six weeks', () => {
  const cells = listCells('2026-12')

  expect(cells).toHaveLength(42)
  // December 1st, 2026 is a Tuesday.
  expect(cells.indexOf('2026-12-01')).toBe(2)
  expect(cells.filter((day) => day.startsWith('2026-12'))).toHaveLength(31)
  expect(cells[0]).toBe('2026-11-29')
})

test('goes over the end of a year and through a leap February', () => {
  expect(shiftMonth('2026-12', 1)).toBe('2027-01')
  expect(shiftDay('2026-01-01', -1)).toBe('2025-12-31')
  expect(periodOfMonth('2028-02').to).toBe('2028-02-29')
})

test('two days chosen backwards are still a period', () => {
  expect(orderPeriod('2026-12-20', '2026-12-10')).toEqual({
    from: '2026-12-10',
    to: '2026-12-20',
  })
})

test('names the months in Portuguese', () => {
  expect(nameMonth('2026-03')).toBe('Março de 2026')
  expect(listMonths(2026).at(-1)).toEqual({ month: '2026-12', name: 'Dezembro', short: 'Dez' })
})
