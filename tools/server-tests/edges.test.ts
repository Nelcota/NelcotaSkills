import { afterAll, beforeAll, expect, test } from 'bun:test'

import { addDays } from '#contract'
import { openSession } from '#server/auth'
import {
  askRefund,
  canUsePaid,
  checkCoupon,
  payWithCard,
  readBilling,
  runWaitingDays,
  stopRenewal,
} from '#server/billing'
import { cleanUp } from '#server/cleanup'
import { moveClock, readToday } from '#server/clock'
import { sendMessage } from '#server/help'
import { setFavorite } from '#server/library'
import { takeTurn } from '#server/limits'
import { readSession } from '#server/session'

import { orderSchema } from '../../src/shared/backend/backend.schema'
import { hasDatabase, openTestSite, readLastMail, TestBrowser, type TestSql } from './test-site'

// The last value that is accepted, and the first that is not.

const ORDER = {
  plan: 'monthly',
  name: 'Ana Souza',
  document: '529.982.247-25',
  couponCode: null,
} as const
const CARD = { number: '4242 4242 4242 4242', expiry: '12/30', securityCode: '123' }
const FAILS_LATER = { ...CARD, number: '4000 0000 0000 0341' }

/** Left out only on a computer without the database: CI always has one. */
const onSite = test.skipIf(!hasDatabase)

let sql: TestSql

beforeAll(async () => {
  if (!hasDatabase) return

  sql = await openTestSite('edges')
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

const wait = async (days: number) => {
  await moveClock(days)
  await runWaitingDays()
}

test.each([
  ['529.982.247-25', true],
  ['12.ABC.345/01DE-35', true],
  ['529.982.247-26', false],
  ['abcdefghijk', false],
  ['', false],
])('the server takes the document %s: %s', (document, isTaken) => {
  expect(orderSchema.safeParse({ ...ORDER, document }).success).toBe(isTaken)
})

test.each([
  ['Ana', true],
  ['李', true],
  ['   ', false],
  ['\u200B\u200B', false],
  ['x'.repeat(120), true],
  ['x'.repeat(121), false],
])('the server takes the name %j: %s', (name, isTaken) => {
  expect(orderSchema.safeParse({ ...ORDER, name }).success).toBe(isTaken)
})

onSite('the fifth try passes, the sixth does not, and a new window starts over', async () => {
  const limit = { max: 5, minutes: 15 }
  const answers: boolean[] = []

  for (const _ of Array.from({ length: 6 })) answers.push(await takeTurn('edge', limit))

  expect(answers).toEqual([true, true, true, true, true, false])

  await sql`update rate_limit set resets_at = now() where key = 'edge'`

  expect(await takeTurn('edge', limit)).toBe(true)
})

onSite('the number of a message goes on past four digits', async () => {
  const ask = async (number: number) => {
    await sql`select setval('ticket_number', ${number}, false)`

    const sent = await sendMessage({
      topic: 'other',
      message: 'Oi',
      email: `pessoa${String(number)}@exemplo.com`,
      owner: null,
    })

    return sent.ok ? sent.value.id.slice(5) : sent.error
  }

  expect(await ask(7)).toBe('0007')
  expect(await ask(1000)).toBe('1000')
  expect(await ask(9999)).toBe('9999')
  // Cut at four digits it would be 1000 again, and the message would be refused.
  expect(await ask(10_000)).toBe('10000')
})

onSite('a coupon works on its last day, and not on the next', async () => {
  const today = await readToday()

  await sql`insert into coupon (code, percent, expires_on) values ('HOJE', 10, ${today}), ('ONTEM', 10, ${addDays(today, -1)})`

  const check = (code: string) => checkCoupon('ana', { code, plan: 'monthly' })

  expect(await check('HOJE')).toMatchObject({ ok: true })
  expect(await check('ONTEM')).toMatchObject({ error: 'expired' })
})

onSite('the money comes back until the seventh day', async () => {
  const [bia, caio] = [await newPerson('bia'), await newPerson('caio')]

  await payWithCard(bia, { order: ORDER, card: CARD })
  await payWithCard(caio, { order: ORDER, card: CARD })
  await wait(7)

  expect(await askRefund(bia)).toEqual({ ok: true, value: null })

  await wait(1)

  expect(await askRefund(caio)).toEqual({ ok: false, error: 'too-late' })
})

onSite(
  'the reminder says the price the person pays, not the one of today',
  async () => {
    const duda = await newPerson('duda')

    await payWithCard(duda, { order: ORDER, card: CARD })
    // Who subscribed when it cost less keeps that price.
    await sql`update subscription set price = 4990 where user_id = 'duda'`

    const nextChargeOn = (await readBilling('duda')).subscription?.nextChargeOn ?? ''

    while (addDays(await readToday(), 5) < nextChargeOn) await wait(1)

    const { html, to } = await readLastMail(sql, 'renewal-notice')

    expect(to).toBe('duda@exemplo.com')
    expect(html).toContain('49,90')
    expect(html).not.toContain('99,90')

    await wait(5)

    expect((await readBilling('duda')).receipts[0]?.total).toBe(4990)
  },
  30_000,
)

onSite('who cancels with a charge late is not promised days that are over', async () => {
  const eva = await newPerson('eva')

  await payWithCard(eva, { order: ORDER, card: FAILS_LATER })
  await wait(32)
  await stopRenewal(eva)

  const { subscription } = await readBilling('eva')

  expect(canUsePaid(subscription, await readToday())).toBe(false)

  const { subject, html } = await readLastMail(sql, 'subscription-canceled')

  expect(subject).toBe('Sua assinatura terminou')
  expect(html).not.toContain('Você usa até')
})

onSite('what is over is forgotten, and what still works stays', async () => {
  await newPerson('fabi')
  await sql`insert into rate_limit (key, count, resets_at) values
    ('velho', 9, now() - interval '2 days'), ('novo', 1, now() + interval '5 minutes')`
  await sql`insert into "user" (id, name, email, created_at) values
    ('largado', '', 'largado@exemplo.com', now() - interval '8 days'),
    ('recente', '', 'recente@exemplo.com', now() - interval '6 days')`
  await cleanUp()

  const keys = await sql<
    { key: string }[]
  >`select key from rate_limit where key in ('velho', 'novo')`
  const people = await sql<{ id: string }[]>`
    select id from "user" where id in ('largado', 'recente', 'fabi') order by id`

  expect(keys.map(({ key }) => key)).toEqual(['novo'])
  expect(people.map(({ id }) => id)).toEqual(['fabi', 'recente'])
})

onSite('a favorite that is not a skill is not kept', async () => {
  const gil = await newPerson('gil')

  await setFavorite(gil, { skill: 'nelcota-inventada', isFavorite: true })
  await setFavorite(gil, { skill: 'nelcota-forms', isFavorite: true })

  expect((await readSession(gil)).favoriteSkills).toEqual(['nelcota-forms'])
})
