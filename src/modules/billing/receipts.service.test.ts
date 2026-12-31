import { expect, test } from 'bun:test'

import type { Receipt, Session } from '#shared/backend'
import { periodOfYear } from '#shared/calendar'

import { receiptsTable } from './receipts-table.service'
import {
  describePeriod,
  filterReceipts,
  markCharges,
  readLimits,
  readPeriod,
  sumReceipts,
} from './receipts.service'

const TODAY = '2026-12-30'

const receipt = (paidOn: string, change: Partial<Receipt> = {}): Receipt => ({
  id: `${paidOn.slice(0, 4)}-1`,
  paidOn,
  plan: 'monthly',
  total: 9990,
  discount: null,
  method: { kind: 'pix' },
  refundedOn: null,
  periodEndsOn: paidOn,
  nextChargeOn: null,
  ...change,
})

const RECEIPTS = [
  receipt('2026-12-18'),
  receipt('2026-11-18', { method: { kind: 'card', lastDigits: '4242' } }),
  receipt('2025-12-18', { refundedOn: '2025-12-20' }),
]

const SESSION: Session = {
  account: { email: 'ana@exemplo.com', name: 'Ana', document: null, hasPassword: true },
  subscription: {
    status: 'active',
    plan: 'monthly',
    price: 9990,
    startedOn: '2025-12-18',
    nextChargeOn: '2027-01-18',
    usableUntil: '2027-01-17',
    refundUntil: null,
    graceUntil: null,
    method: { kind: 'pix' },
    nextPlan: null,
  },
  receipts: RECEIPTS,
  devices: [],
}

test('with nothing asked, shows the whole year of the latest receipt', () => {
  expect(readPeriod({}, RECEIPTS, TODAY)).toEqual(periodOfYear(2026))
  expect(readPeriod({ de: '2025-06-01' }, RECEIPTS, TODAY)).toEqual({
    from: '2025-06-01',
    to: '2025-12-31',
  })
})

test('filters by the days, both included, and by the way it was paid', () => {
  const period = { from: '2026-11-18', to: '2026-12-18' }

  expect(filterReceipts(RECEIPTS, period, 'all')).toHaveLength(2)
  expect(filterReceipts(RECEIPTS, period, 'card')).toHaveLength(1)
})

test('what was given back does not count as paid', () => {
  expect(sumReceipts(RECEIPTS)).toBe(19_980)
})

test('the calendar marks what was paid and what comes next, and goes no further', () => {
  const { done, next } = markCharges(SESSION, TODAY)

  expect([...done]).toEqual(['2026-12-18', '2026-11-18', '2025-12-18'])
  expect(next).toBe('2027-01-18')
  expect(readLimits(SESSION, TODAY)).toEqual({ from: '2025-12-01', to: '2027-01-31' })
})

test('says a period in the fewest words', () => {
  expect(describePeriod(periodOfYear(2026))).toBe('em 2026')
  expect(describePeriod({ from: '2026-03-01', to: '2026-03-31' })).toBe('em março de 2026')
  expect(describePeriod({ from: '2026-03-02', to: '2026-04-05' })).toStartWith('de 2 de mar.')
  expect(describePeriod({ from: '2026-03-02', to: '2026-03-05' })).toStartWith(
    'de 2 a 5 de mar.',
  )
})

test('the spreadsheet opens in columns, with decimal commas', () => {
  const { name, text } = receiptsTable(RECEIPTS, periodOfYear(2026))
  const [, first] = text.split('\r\n')

  expect(name).toEndWith('.csv')
  expect(first).toContain(';99,90;')
  expect(first?.split(';')).toHaveLength(7)
})
