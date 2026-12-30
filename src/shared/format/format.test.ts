import { expect, test } from 'bun:test'

import { formatDay } from './format-day'
import { formatMoney } from './format-money'

test('money comes in reais, from cents', () => {
  expect(formatMoney(9990)).toBe('R$\u00A099,90')
  expect(formatMoney(119_880)).toBe('R$\u00A01.198,80')
  expect(formatMoney(0)).toBe('R$\u00A00,00')
})

test('a day is written in Portuguese and never moves with the time zone', () => {
  expect(formatDay('2027-01-28')).toBe('28 de janeiro de 2027')
  expect(formatDay('2026-12-28', 'short')).toBe('28 de dez. de 2026')
  expect(formatDay('2027-01-01', 'month')).toBe('1 de janeiro')
  expect(formatDay('2027-01-01', 'numeric')).toBe('01/01/2027')
})
