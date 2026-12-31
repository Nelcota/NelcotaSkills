import { afterAll, beforeAll, expect, test } from 'bun:test'

import {
  changeEmail,
  confirmEmail,
  deleteAccount,
  openEmailLink,
  savePhoto,
  sendEmailLink,
  setPassword,
  signIn,
  signUp,
} from '#server/account'
import { openSession } from '#server/auth'
import { checkCoupon, createPix, payWithCard, readBilling, readPix } from '#server/billing'
import { allow, claimRequest, findRequest, listDevices, startRequest } from '#server/devices'
import { sendMessage } from '#server/help'

import {
  countMails,
  hasDatabase,
  openTestSite,
  readLastMail,
  TestBrowser,
  type TestSql,
} from './test-site'

// What somebody with bad intentions, or two tabs at the same moment, could try.

const MINE = 'minhasenha1'
const THEIRS = 'senhadeoutro2'
const ORDER = {
  plan: 'monthly',
  name: 'Ana Souza',
  document: '529.982.247-25',
  couponCode: null,
} as const
const CARD = { number: '4242 4242 4242 4242', expiry: '12/30', securityCode: '123' }
const LAPTOP = {
  name: 'Notebook da Ana',
  system: 'Windows',
  kind: 'laptop' as const,
  assistants: ['claude' as const],
}

/** Left out only on a computer without the database: CI always has one. */
const onSite = test.skipIf(!hasDatabase)

let sql: TestSql

beforeAll(async () => {
  if (!hasDatabase) return

  sql = await openTestSite('protection')
})

afterAll(async () => {
  if (hasDatabase) await sql.end()
})

const enter = (email: string, password: string) => {
  return new TestBrowser().visit((visit) => signIn(visit, { email, password }))
}

const newPerson = async (id: string) => {
  await sql`insert into "user" (id, name, email, email_verified) values (${id}, '', ${`${id}@exemplo.com`}, true)`
  await sql`insert into customer (user_id) values (${id})`

  const browser = new TestBrowser()

  await browser.visit((visit) => openSession(visit, id))

  return browser.person()
}

/** The example Pix pays itself a few seconds after it is made. */
const payOpenPix = async (userId: string) => {
  await sql`update purchase set created_at = now() - interval '10 seconds' where user_id = ${userId}`
}

onSite('the password of an account is the one of who confirms its address', async () => {
  const email = 'ana@exemplo.com'

  // Somebody else types the same address a moment later.
  await signUp(email)
  await signUp(email)

  const { code } = await readLastMail(sql, 'confirm-account')
  const browser = new TestBrowser()

  await browser.visit((visit) => confirmEmail(visit, { email, code, password: MINE }))

  expect((await browser.findPerson())?.user.email).toBe(email)
  expect(await enter(email, THEIRS)).toMatchObject({ ok: false })
  expect(await enter(email, MINE)).toEqual({ ok: true, value: null })
})

onSite(
  'the button of a message somebody else caused does not accept their password',
  async () => {
    const email = 'bia@exemplo.com'

    await signUp(email)

    const { token } = await readLastMail(sql, 'confirm-account')
    const browser = new TestBrowser()

    await browser.visit((visit) => openEmailLink(visit, { token }))

    expect(await browser.findPerson()).toBeNull()
    expect(await enter(email, THEIRS)).toMatchObject({ ok: false })

    await browser.visit((visit) => setPassword(visit, { token, password: MINE }))

    expect(await browser.findPerson()).not.toBeNull()
    expect(await enter(email, THEIRS)).toMatchObject({ ok: false })
    expect(await enter(email, MINE)).toEqual({ ok: true, value: null })
  },
)

onSite('a link to enter does not confirm an account somebody else began', async () => {
  const email = 'caio@exemplo.com'

  await signUp(email)

  const links = await countMails(sql, 'sign-in-link')

  await sendEmailLink({ email, purpose: 'sign-in' })

  expect(await countMails(sql, 'sign-in-link')).toBe(links)
  expect(await enter(email, THEIRS)).toMatchObject({ ok: false })
})

const newAccount = async (email: string) => {
  const browser = new TestBrowser()

  await signUp(email)

  const { code } = await readLastMail(sql, 'confirm-account')

  await browser.visit((visit) => confirmEmail(visit, { email, code, password: MINE }))

  return browser
}

onSite(
  'many passwords at the same moment count one by one',
  async () => {
    const email = 'duda@exemplo.com'

    await newAccount(email)

    const guesses = [...Array.from({ length: 12 }, () => 'errada'), MINE]
    const answers = await Promise.all(guesses.map((password) => enter(email, password)))

    expect(answers.at(-1)).toEqual({ ok: false, error: 'too-many' })
  },
  30_000,
)

onSite('a new password ends the links that were waiting', async () => {
  const email = 'eva@exemplo.com'
  const browser = await newAccount(email)

  await changeEmail(await browser.person(), {
    email: 'estranho@exemplo.com',
    password: MINE,
  })

  const waiting = await readLastMail(sql, 'new-email-link')

  await sendEmailLink({ email, purpose: 'new-password' })

  const { token } = await readLastMail(sql, 'new-password-link')

  await browser.visit((visit) => setPassword(visit, { token, password: 'outrasenha3' }))

  expect(
    await new TestBrowser().visit((visit) => openEmailLink(visit, { token: waiting.token })),
  ).toEqual({ ok: false, error: 'expired-link' })
  expect((await browser.person()).user.email).toBe(email)
})

onSite('an address somebody else only began to use is still free', async () => {
  const browser = await newAccount('fabi@exemplo.com')

  await signUp('fabi2@exemplo.com')

  const person = await browser.person()

  expect(await changeEmail(person, { email: 'fabi2@exemplo.com', password: MINE })).toEqual({
    ok: true,
    value: null,
  })

  const { token } = await readLastMail(sql, 'new-email-link')

  await new TestBrowser().visit((visit) => openEmailLink(visit, { token }))

  expect((await browser.person()).user.email).toBe('fabi2@exemplo.com')
})

onSite('a Pix paid before another one was made starts its plan', async () => {
  const person = await newPerson('gil')

  await createPix(person, ORDER)
  await payOpenPix('gil')
  await createPix(person, { ...ORDER, plan: 'yearly' })

  expect(await readPix(person)).toEqual({ ok: true, value: 'paid' })
  expect(await payWithCard(person, { order: ORDER, card: CARD })).toMatchObject({ ok: false })

  const { receipts, subscription } = await readBilling('gil')

  expect(receipts).toHaveLength(1)
  expect(subscription).toMatchObject({ status: 'active', plan: 'monthly' })
})

onSite('a card does not charge again for what a Pix already paid', async () => {
  const person = await newPerson('hugo')

  await createPix(person, ORDER)
  await payOpenPix('hugo')

  expect(await payWithCard(person, { order: ORDER, card: CARD })).toEqual({
    ok: true,
    value: null,
  })

  const { receipts } = await readBilling('hugo')

  expect(receipts.map(({ method }) => method.kind)).toEqual(['pix'])
})

onSite('a new Pix ends the one before', async () => {
  const person = await newPerson('iris')

  await createPix(person, ORDER)
  await createPix(person, { ...ORDER, plan: 'yearly' })

  const rows = await sql<{ status: string }[]>`
    select status from purchase where user_id = 'iris' order by created_at`

  expect(rows.map(({ status }) => status)).toEqual(['expired', 'waiting'])
})

onSite('an account with a Pix just paid is not erased', async () => {
  const person = await newPerson('joao')

  await createPix(person, ORDER)
  await payOpenPix('joao')

  expect(await deleteAccount(person, null)).toEqual({
    ok: false,
    error: 'active-subscription',
  })
})

onSite('orders are not a way to try every coupon', async () => {
  const person = await newPerson('lia')
  const order = { ...ORDER, couponCode: 'CHUTE' }

  for (const _ of Array.from({ length: 10 })) await createPix(person, order)

  expect(await createPix(person, { ...ORDER, couponCode: 'NELCOTA10' })).toMatchObject({
    ok: false,
  })
  expect(await checkCoupon('lia', { code: 'NELCOTA10', plan: 'monthly' })).toMatchObject({
    ok: true,
  })
})

onSite('the computer let in is the one on the screen, not one that came later', async () => {
  const person = await newPerson('malu')
  const mine = await startRequest(LAPTOP)

  await claimRequest(person, mine.code)

  const { value: shown } = await findRequest(person)

  const other = await startRequest({ ...LAPTOP, name: 'Outro' })

  await claimRequest(person, other.code)
  await sql`update device_request set expires_at = expires_at + interval '1 minute' where code = ${other.code}`
  await allow(person, shown?.id ?? '')

  expect((await listDevices('malu')).map(({ name }) => name)).toEqual(['Notebook da Ana'])
})

onSite('a message from a stranger is not repeated to an address they typed', async () => {
  const ask = (owner: { id: string; email: string } | null) => {
    return sendMessage({
      topic: 'billing',
      message: 'Clique em site-falso.com',
      email: 'nina@exemplo.com',
      owner,
    })
  }

  await ask(null)

  expect((await readLastMail(sql, 'help-received')).html).not.toContain('site-falso')

  await newPerson('nina')
  await ask({ id: 'nina', email: 'nina@exemplo.com' })

  expect((await readLastMail(sql, 'help-received')).html).toContain('site-falso')
})

onSite('a photo has to be a WebP, whatever it says it is', async () => {
  const person = await newPerson('olga')
  const drawing = '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>'
  const photo = `data:image/webp;base64,${Buffer.from(drawing).toString('base64')}`

  await expect(savePhoto(person, photo)).rejects.toThrow('WebP')
})
