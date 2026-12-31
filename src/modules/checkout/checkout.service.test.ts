import { expect, test } from 'bun:test'

import { buildQuote, checkBuyer, formatTimeLeft, yearlySavingPercent } from './checkout.service'

const TODAY = '2026-12-28'
const COUPON = { code: 'NELCOTA10', percent: 10 }
const ANA = {
  name: 'Ana Souza',
  document: '123.456.789-09',
  number: '',
  expiry: '',
  securityCode: '',
}

test('the monthly plan charges its price now and again a month later', () => {
  expect(buildQuote({ plan: 'monthly', coupon: null, today: TODAY })).toMatchObject({
    full: 9990,
    total: 9990,
    renewal: 9990,
    nextChargeOn: '2027-01-28',
  })
})

test('a coupon takes from the first charge only', () => {
  expect(buildQuote({ plan: 'monthly', coupon: COUPON, today: TODAY })).toMatchObject({
    couponDiscount: 999,
    total: 8991,
    renewal: 9990,
  })
})

test('the yearly plan shows what twelve months would cost and what it saves', () => {
  expect(buildQuote({ plan: 'yearly', coupon: COUPON, today: TODAY })).toMatchObject({
    full: 119_880,
    yearlyDiscount: 29_980,
    couponDiscount: 8990,
    total: 80_910,
    nextChargeOn: '2027-12-28',
  })
  expect(yearlySavingPercent()).toBe(25)
})

test('the card is only checked when it is the one paying', () => {
  const now = new Date(2026, 11, 29)
  const card = { ...ANA, number: '4000 0000', expiry: '01/20', securityCode: '12' }

  expect(checkBuyer(ANA, 'pix', now)).toEqual({})
  expect(Object.keys(checkBuyer(ANA, 'card', now))).toEqual([
    'number',
    'expiry',
    'securityCode',
  ])
  expect(checkBuyer(card, 'card', now).expiry?.problem).toBe('Cartão vencido.')
  expect(checkBuyer({ ...ANA, document: '123.456.789-00' }, 'pix', now).document?.problem).toBe(
    'Este número não existe.',
  )
})

test('the time left never goes below zero', () => {
  expect(formatTimeLeft(900_000)).toBe('15:00')
  expect(formatTimeLeft(61_000)).toBe('1:01')
  expect(formatTimeLeft(-5)).toBe('0:00')
})
