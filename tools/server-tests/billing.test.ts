import { afterAll, beforeAll, expect, test } from 'bun:test'

import { addDays, addPeriod } from '#contract'
import { deleteAccount, signInWithGoogle } from '#server/account'
import { openSession } from '#server/auth'
import {
  askRefund,
  canUsePaid,
  changePlan,
  checkCoupon,
  createPix,
  payWithCard,
  payWithPixFromNowOn,
  readBilling,
  readPix,
  renewAgain,
  runWaitingDays,
  stopRenewal,
} from '#server/billing'
import { moveClock, readToday } from '#server/clock'
import { listSkillVersions, readSkillFiles } from '#server/skills'

import {
  countMails,
  hasDatabase,
  openTestSite,
  readLastMail,
  TestBrowser,
  type TestSql,
} from './test-site'

const ORDER = {
  plan: 'monthly',
  name: 'Ana Souza',
  document: '529.982.247-25',
  couponCode: null,
} as const
const CARD = { number: '4242 4242 4242 4242', expiry: '12/30', securityCode: '123' }
const REFUSED = { ...CARD, number: '4000 0000 0000 0002' }
const FAILS_LATER = { ...CARD, number: '4000 0000 0000 0341' }

/** Left out only on a computer without the database: CI always has one. */
const onSite = test.skipIf(!hasDatabase)

let sql: TestSql

beforeAll(async () => {
  if (!hasDatabase) return

  sql = await openTestSite('billing')
  await runWaitingDays()
})

afterAll(async () => {
  if (hasDatabase) await sql.end()
})

const newPerson = async (id: string) => {
  await sql`insert into "user" (id, name, email, email_verified) values (${id}, '', ${`${id}@exemplo.com`}, true)`
  await sql`insert into customer (user_id) values (${id})`

  const browser = new TestBrowser()

  await browser.visit((visit) => openSession(visit, id))

  return browser.person()
}

/** Days go by one at a time or many at once: the work of each is done in order. */
const wait = async (days: number) => {
  await moveClock(days)
  await runWaitingDays()
}

onSite(
  'a card pays once, even with two clicks, and the server works out the price',
  async () => {
    const person = await newPerson('ana')
    const today = await readToday()

    const pay = () => {
      return payWithCard(person, { order: { ...ORDER, couponCode: 'nelcota10' }, card: CARD })
    }

    const answers = await Promise.all([pay(), pay()])

    expect(answers.filter(({ ok }) => ok)).toHaveLength(1)

    const { subscription, receipts } = await readBilling('ana')

    expect(receipts).toHaveLength(1)
    expect(receipts[0]).toMatchObject({
      total: 8991,
      discount: { code: 'NELCOTA10', amount: 999 },
      method: { kind: 'card', lastDigits: '4242' },
      payer: { name: 'Ana Souza', document: '***.982.247-**', email: 'ana@exemplo.com' },
    })
    expect(subscription).toMatchObject({
      status: 'active',
      price: 9990,
      nextChargeOn: addPeriod(today, 'monthly'),
      refundUntil: addDays(today, 7),
    })
    expect((await readLastMail(sql, 'receipt')).to).toBe('ana@exemplo.com')
  },
)

onSite(
  'a refused card leaves nothing behind, and coupons say why they do not work',
  async () => {
    const person = await newPerson('bia')

    expect(await payWithCard(person, { order: ORDER, card: REFUSED })).toEqual({
      ok: false,
      error: 'refused',
    })
    expect(await readBilling('bia')).toEqual({ subscription: null, receipts: [] })

    const check = (code: string) => checkCoupon('bia', { code, plan: 'monthly' })

    expect(await check('NADA')).toMatchObject({ error: 'not-found' })
    expect(await check('VENCIDO')).toMatchObject({ error: 'expired' })
    expect(await check('ANUAL10')).toMatchObject({ error: 'yearly-only' })
    expect(await check('SEMREDE')).toMatchObject({ error: 'unavailable' })
  },
)

onSite('a Pix starts the plan only when it is paid, and only once', async () => {
  const person = await newPerson('caio')

  await createPix(person, ORDER)

  expect(await readPix(person)).toEqual({ ok: true, value: 'waiting' })
  expect((await readBilling('caio')).subscription).toBeNull()

  await sql`update purchase set created_at = now() - interval '10 seconds' where user_id = 'caio'`

  const answers = await Promise.all([readPix(person), readPix(person)])

  expect(answers).toEqual([
    { ok: true, value: 'paid' },
    { ok: true, value: 'paid' },
  ])
  expect((await readBilling('caio')).receipts).toHaveLength(1)
})

onSite('a plan reminds, renews by itself and changes on the next charge', async () => {
  const person = await newPerson('duda')

  await payWithCard(person, { order: ORDER, card: CARD })
  await changePlan(person, 'yearly')

  const first = (await readBilling('duda')).subscription?.nextChargeOn ?? ''
  const reminders = await countMails(sql, 'renewal-notice')

  await wait(35)

  const { subscription, receipts } = await readBilling('duda')

  expect(await countMails(sql, 'renewal-notice')).toBeGreaterThan(reminders)
  expect(receipts).toHaveLength(2)
  expect(receipts[0]).toMatchObject({ plan: 'yearly', total: 89_900, paidOn: first })
  expect(subscription).toMatchObject({
    status: 'active',
    plan: 'yearly',
    nextPlan: null,
    nextChargeOn: addPeriod(first, 'yearly'),
  })
  // The days to give up were of the first payment only.
  expect(await askRefund(person)).toEqual({ ok: false, error: 'too-late' })
})

onSite('a charge that fails gives some days, and a new way to pay saves the plan', async () => {
  const person = await newPerson('eva')

  await payWithCard(person, { order: ORDER, card: FAILS_LATER })
  await wait(32)

  const late = (await readBilling('eva')).subscription

  expect(late?.status).toBe('past-due')
  expect(canUsePaid(late, await readToday())).toBe(true)
  expect((await readLastMail(sql, 'payment-failed')).to).toBe('eva@exemplo.com')

  expect(await payWithPixFromNowOn(person)).toEqual({ ok: true, value: null })

  const { subscription, receipts } = await readBilling('eva')

  expect(subscription).toMatchObject({ status: 'active', graceUntil: null })
  expect(receipts).toHaveLength(2)
})

onSite('with nobody paying, the plan ends after the days of grace', async () => {
  const person = await newPerson('fabi')

  await payWithCard(person, { order: ORDER, card: FAILS_LATER })
  await wait(45)

  const { subscription, receipts } = await readBilling('fabi')

  expect(subscription?.status).toBe('ended')
  expect(canUsePaid(subscription, await readToday())).toBe(false)
  expect(receipts).toHaveLength(1)
  expect((await readLastMail(sql, 'subscription-ended')).to).toBe('fabi@exemplo.com')
})

onSite(
  'a canceled plan works until the last day paid, and can come back before it',
  async () => {
    const person = await newPerson('gil')

    await payWithCard(person, { order: ORDER, card: CARD })
    await stopRenewal(person)

    const canceled = (await readBilling('gil')).subscription
    const lastDay = canceled?.usableUntil ?? ''

    expect(canUsePaid(canceled, lastDay)).toBe(true)
    expect(canUsePaid(canceled, addDays(lastDay, 1))).toBe(false)
    expect(await renewAgain(person)).toEqual({ ok: true, value: null })

    await stopRenewal(person)
    await wait(40)

    expect((await readBilling('gil')).receipts).toHaveLength(1)
    expect(await renewAgain(person)).toEqual({ ok: false, error: 'unavailable' })
  },
)

onSite('giving up in the first days gives everything back, once', async () => {
  const person = await newPerson('hugo')

  await payWithCard(person, { order: ORDER, card: CARD })

  const answers = await Promise.all([askRefund(person), askRefund(person)])

  expect(answers.filter(({ ok }) => ok)).toHaveLength(1)

  const { subscription, receipts } = await readBilling('hugo')

  expect(subscription?.status).toBe('ended')
  expect(receipts[0]).toMatchObject({ refundedOn: await readToday(), nextChargeOn: null })
})

onSite('the paid skills are given only while the plan works', async () => {
  const person = await newPerson('iris')

  expect(await listSkillVersions('iris')).toHaveLength(2)
  expect(await readSkillFiles('iris', 'nelcota-forms')).toBeNull()

  await payWithCard(person, { order: ORDER, card: CARD })

  expect(await listSkillVersions('iris')).toHaveLength(12)
  expect((await readSkillFiles('iris', 'nelcota-forms'))?.files.length).toBeGreaterThan(1)

  await askRefund(person)

  expect(await listSkillVersions('iris')).toHaveLength(2)
})

onSite('a receipt never changes, and stays when the account goes away', async () => {
  const person = await newPerson('joao')

  await payWithCard(person, { order: ORDER, card: CARD })

  expect(await deleteAccount(person, null)).toEqual({
    ok: false,
    error: 'active-subscription',
  })

  const [id] = (await readBilling('joao')).receipts.map((receipt) => receipt.id)

  await expect(
    sql`update receipt set total = 1 where id = ${id ?? ''}`.execute(),
  ).rejects.toThrow('never changes')
  await expect(sql`delete from receipt where id = ${id ?? ''}`.execute()).rejects.toThrow(
    'never deleted',
  )

  await askRefund(person)
  await deleteAccount(person, null)

  const [kept] = await sql`select user_id, payer_name from receipt where id = ${id ?? ''}`

  expect(kept).toEqual({ user_id: null, payer_name: 'Ana Souza' })
})

onSite('who has no plan cannot be charged, refunded or changed', async () => {
  const browser = new TestBrowser()

  await browser.visit(signInWithGoogle)

  const person = await browser.person()

  expect(await changePlan(person, 'yearly')).toMatchObject({ error: 'unavailable' })
  expect(await stopRenewal(person)).toMatchObject({ error: 'unavailable' })
  expect(await askRefund(person)).toMatchObject({ error: 'too-late' })
  expect(await readPix(person)).toEqual({ ok: true, value: 'expired' })
})

onSite('a plan keeps its day of the month, even after a shorter one', async () => {
  const person = await newPerson('lia')

  await payWithCard(person, { order: ORDER, card: CARD })
  // As if it had begun on the 31st and were due on the last day of February.
  await sql`update subscription set started_on = '2026-12-31', next_charge_on = '2027-02-28',
    usable_until = '2027-02-27' where user_id = 'lia'`
  await wait(120)

  const { receipts } = await readBilling('lia')
  const due = receipts.map(({ nextChargeOn }) => nextChargeOn)

  expect(due).toContain('2027-03-31')
  expect(due).toContain('2027-04-30')
})
