import { expect, test } from 'bun:test'

import type { Receipt, Session, Subscription } from '#shared/backend'

import {
  canAskRefund,
  canUsePaidSkills,
  readCycle,
  readPlanNews,
  readPlanState,
} from './billing.service'

const SUBSCRIPTION: Subscription = {
  status: 'active',
  plan: 'monthly',
  price: 9990,
  startedOn: '2026-12-28',
  nextChargeOn: '2027-01-28',
  usableUntil: '2027-01-27',
  refundUntil: '2027-01-04',
  graceUntil: null,
  method: { kind: 'pix' },
  nextPlan: null,
}

const RECEIPT: Receipt = {
  id: '2026-000128',
  paidOn: '2026-12-28',
  plan: 'monthly',
  total: 9990,
  discount: null,
  method: { kind: 'pix' },
  refundedOn: null,
  periodEndsOn: '2027-01-27',
  nextChargeOn: '2027-01-28',
}

const sessionWith = (
  subscription: Partial<Subscription>,
  receipt: Partial<Receipt> = {},
): Session => ({
  account: { email: 'ana@exemplo.com', name: null, document: null, hasPassword: true },
  subscription: { ...SUBSCRIPTION, ...subscription },
  receipts: [{ ...RECEIPT, ...receipt }],
  devices: [],
})

test('a canceled plan works until its last paid day and ends the day after', () => {
  const session = sessionWith({ status: 'canceled' })

  expect(readPlanState(session, '2027-01-27')).toBe('canceled')
  expect(canUsePaidSkills(session, '2027-01-27')).toBe(true)
  expect(readPlanState(session, '2027-01-28')).toBe('ended')
  expect(canUsePaidSkills(session, '2027-01-28')).toBe(false)
})

test('a payment that failed leaves the skills until the grace day', () => {
  const session = sessionWith({ status: 'past-due', graceUntil: '2027-01-04' })

  expect(canUsePaidSkills(session, '2027-01-04')).toBe(true)
  expect(readPlanNews(session, '2027-01-04')?.text).toContain('funcionam até 4 de janeiro')
  expect(canUsePaidSkills(session, '2027-01-05')).toBe(false)
  expect(readPlanNews(session, '2027-01-05')?.text).toContain('pararam em 4 de janeiro')
})

test('a refund says how much went back', () => {
  const session = sessionWith({ status: 'ended' }, { total: 8991, refundedOn: '2026-12-30' })

  expect(readPlanState(session, '2026-12-30')).toBe('refunded')
  expect(readPlanNews(session, '2026-12-30')?.title).toContain('89,91')
})

test('the refund is offered through its last day, also after canceling', () => {
  expect(canAskRefund(SUBSCRIPTION, '2027-01-04')).toBe(true)
  expect(canAskRefund({ ...SUBSCRIPTION, status: 'canceled' }, '2027-01-04')).toBe(true)
  expect(canAskRefund(SUBSCRIPTION, '2027-01-05')).toBe(false)
  expect(canAskRefund({ ...SUBSCRIPTION, refundUntil: null }, '2026-12-28')).toBe(false)
})

test('a month has a blade for each day, and the days that went by are not lit', () => {
  const cycle = readCycle({ plan: 'monthly', nextChargeOn: '2027-01-29' }, '2027-01-10')

  expect(cycle).toEqual({ left: 19, blades: 31, lit: 19 })
})

test('a year has a blade for each month', () => {
  const cycle = readCycle({ plan: 'yearly', nextChargeOn: '2027-12-29' }, '2027-06-29')

  expect(cycle).toEqual({ left: 183, blades: 12, lit: 7 })
})

test('a charge that is late has no day left', () => {
  expect(readCycle({ plan: 'monthly', nextChargeOn: '2027-01-29' }, '2027-02-03').lit).toBe(0)
})
