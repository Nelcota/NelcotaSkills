import { afterEach, beforeEach, expect, jest, setSystemTime, test } from 'bun:test'

import type { Order, Outcome } from '#contract'

import { createDemoAccount } from './demo-account'
import { createDemoBilling } from './demo-billing'
import { createDemoStore } from './demo-state'

const START = new Date(2026, 11, 28, 12)
const EMAIL = 'ana@exemplo.com'

const ORDER: Order = {
  plan: 'monthly',
  name: 'Ana Souza',
  document: '529.982.247-25',
  couponCode: null,
}

/** Lets the demo's latency pass at once. */
const settle = async <Value, Failure extends string>(
  answer: Promise<Outcome<Value, Failure>>,
) => {
  jest.runAllTimers()

  return answer
}

const createCustomer = async () => {
  const store = createDemoStore()

  await settle(
    createDemoAccount(store).confirmEmail({
      email: EMAIL,
      password: 'uma frase longa',
      code: '482913',
    }),
  )

  return { store, billing: createDemoBilling(store) }
}

const passTime = (milliseconds: number) => {
  setSystemTime(new Date(Date.now() + milliseconds))
}

beforeEach(() => {
  jest.useFakeTimers()

  setSystemTime(START)
})

afterEach(() => {
  setSystemTime()

  jest.useRealTimers()

  localStorage.clear()
})

test('each coupon answers by its own rule', async () => {
  const { billing } = await createCustomer()

  const check = (code: string, plan: Order['plan'] = 'monthly') => {
    return settle(billing.checkCoupon({ code, plan }))
  }

  expect(await check('NELCOTA10')).toEqual({
    ok: true,
    value: { code: 'NELCOTA10', percent: 10 },
  })
  expect(await check('ANUAL10')).toEqual({ ok: false, error: 'yearly-only' })
  expect(await check('ANUAL10', 'yearly')).toMatchObject({ ok: true })
  expect(await check('VENCIDO')).toEqual({ ok: false, error: 'expired' })
  expect(await check('OUTRO')).toEqual({ ok: false, error: 'not-found' })
  expect(await check('SEMREDE')).toEqual({ ok: false, error: 'unavailable' })
})

test('a paid Pix starts the subscription, with a receipt and its message', async () => {
  const { store, billing } = await createCustomer()

  await settle(billing.createPix({ ...ORDER, couponCode: 'NELCOTA10' }))

  expect(await billing.readPix()).toEqual({ ok: true, value: 'waiting' })
  expect(store.read().session?.subscription).toBeNull()

  passTime(6000)

  expect(await billing.readPix()).toEqual({ ok: true, value: 'paid' })
  expect(store.read().session).toMatchObject({
    account: { name: 'Ana Souza', document: '***.982.247-**' },
    subscription: {
      status: 'active',
      nextChargeOn: '2027-01-28',
      usableUntil: '2027-01-27',
      refundUntil: '2027-01-04',
      method: { kind: 'pix' },
    },
    receipts: [
      { id: '2026-000128', total: 8991, discount: { code: 'NELCOTA10', amount: 999 } },
    ],
  })
  expect(store.read().mails[0]).toMatchObject({
    kind: 'receipt',
    to: EMAIL,
    reference: '2026-000128',
  })
})

test('the money comes back within 7 days, and not after', async () => {
  const { store, billing } = await createCustomer()
  const card = { number: '4242 4242 4242 4242', expiry: '12/30', securityCode: '123' }

  await settle(billing.payWithCard({ order: ORDER, card }))
  setSystemTime(new Date(2027, 0, 5, 12))

  expect(await settle(billing.askRefund())).toEqual({ ok: false, error: 'too-late' })

  setSystemTime(new Date(2027, 0, 4, 12))

  expect(await settle(billing.askRefund())).toEqual({ ok: true, value: null })
  expect(store.read().session).toMatchObject({
    subscription: { status: 'ended', refundUntil: null },
    receipts: [{ refundedOn: '2027-01-04', nextChargeOn: null }],
  })
  expect(store.read().mails[0]).toMatchObject({ kind: 'refund', reference: '2026-000128' })
})

test('a refused card changes nothing', async () => {
  const { store, billing } = await createCustomer()
  const card = { number: '4000 0000 0000 0002', expiry: '12/30', securityCode: '123' }

  expect(await settle(billing.payWithCard({ order: ORDER, card }))).toEqual({
    ok: false,
    error: 'refused',
  })
  expect(store.read().session?.subscription).toBeNull()
})
