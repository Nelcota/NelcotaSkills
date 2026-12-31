import { afterAll, beforeAll, expect, test } from 'bun:test'
import { createHmac } from 'node:crypto'

import {
  changeEmail,
  confirmEmail,
  confirmTwoSteps,
  deleteAccount,
  leaveOthers,
  listAccesses,
  openEmailLink,
  sendCodeAgain,
  sendEmailLink,
  setPassword,
  signIn,
  signInWithGoogle,
  signOut,
  signUp,
  startTwoSteps,
  stopTwoSteps,
} from '#server/account'

import {
  countMails,
  hasDatabase,
  openTestSite,
  readLastMail,
  TestBrowser,
  type TestSql,
} from './test-site'

const PASSWORD = 'minhasenha1'

/** Left out only on a computer without the database: CI always has one. */
const onSite = test.skipIf(!hasDatabase)

let sql: TestSql

beforeAll(async () => {
  if (!hasDatabase) return

  sql = await openTestSite('account')
})

afterAll(async () => {
  if (hasDatabase) await sql.end()
})

const newPerson = async (email: string) => {
  const browser = new TestBrowser()

  await signUp(email)

  const { code } = await readLastMail(sql, 'confirm-account')

  expect(
    await browser.visit((visit) => confirmEmail(visit, { email, code, password: PASSWORD })),
  ).toEqual({ ok: true, value: null })

  return browser
}

onSite(
  'nobody gets in before the address is confirmed, and the code opens the account',
  async () => {
    const email = 'Ana@Exemplo.com'
    const browser = new TestBrowser()

    expect(await signUp(email)).toEqual({ ok: true, value: null })

    const early = await browser.visit((visit) => signIn(visit, { email, password: PASSWORD }))

    expect(early).toEqual({ ok: false, error: 'wrong-credentials' })

    const wrong = await browser.visit((visit) =>
      confirmEmail(visit, { email, code: '000000', password: PASSWORD }),
    )

    expect(wrong).toEqual({ ok: false, error: 'wrong-code' })

    const { code, to } = await readLastMail(sql, 'confirm-account')

    expect(to).toBe('ana@exemplo.com')

    await browser.visit((visit) => confirmEmail(visit, { email, code, password: PASSWORD }))

    expect((await browser.person()).user.email).toBe('ana@exemplo.com')
    expect(await signUp(email)).toEqual({
      ok: false,
      error: 'email-taken',
    })
  },
)

onSite('the button of the message confirms too, with a password, and only once', async () => {
  await signUp('bia@exemplo.com')

  const { token } = await readLastMail(sql, 'confirm-account')
  const browser = new TestBrowser()
  const opened = await browser.visit((visit) => openEmailLink(visit, { token }))

  expect(opened).toEqual({
    ok: true,
    value: { purpose: 'confirm-account', email: 'bia@exemplo.com' },
  })
  expect(await browser.findPerson()).toBeNull()

  await browser.visit((visit) => setPassword(visit, { token, password: PASSWORD }))

  expect(await browser.findPerson()).not.toBeNull()
  expect(await browser.visit((visit) => openEmailLink(visit, { token }))).toEqual({
    ok: false,
    error: 'expired-link',
  })
})

onSite('too many wrong passwords lock the address, even for the right one', async () => {
  const email = 'caio@exemplo.com'

  await newPerson(email)

  const attempt = (password: string) => {
    return new TestBrowser().visit((visit) => signIn(visit, { email, password }))
  }

  for (const _ of [1, 2, 3, 4]) {
    expect(await attempt('errada')).toEqual({ ok: false, error: 'wrong-credentials' })
  }

  expect(await attempt('errada')).toEqual({ ok: false, error: 'too-many' })
  expect(await attempt(PASSWORD)).toEqual({ ok: false, error: 'too-many' })
})

onSite('a link for an address with no account answers the same and sends nothing', async () => {
  const before = await countMails(sql, 'sign-in-link')

  expect(await sendEmailLink({ email: 'ninguem@exemplo.com', purpose: 'sign-in' })).toEqual({
    ok: true,
    value: null,
  })
  expect(await countMails(sql, 'sign-in-link')).toBe(before)
})

onSite('a new password closes the other browsers and cannot be the one of before', async () => {
  const email = 'duda@exemplo.com'
  const old = await newPerson(email)

  await sendEmailLink({ email, purpose: 'new-password' })

  const { token } = await readLastMail(sql, 'new-password-link')
  const browser = new TestBrowser()

  const change = (password: string) => {
    return browser.visit((visit) => setPassword(visit, { token, password }))
  }

  expect(await change(PASSWORD)).toEqual({ ok: false, error: 'same-password' })
  expect(await change('outrasenha2')).toEqual({ ok: true, value: null })
  expect(await change('maisuma333')).toEqual({ ok: false, error: 'expired-link' })
  expect(await old.findPerson()).toBeNull()
  expect(await browser.findPerson()).not.toBeNull()
})

onSite(
  'the address changes only when the new one opens the link, and the old one hears',
  async () => {
    const browser = await newPerson('eva@exemplo.com')
    const person = await browser.person()

    const ask = (email: string, password: string) => changeEmail(person, { email, password })

    expect(await ask('eva2@exemplo.com', 'errada')).toEqual({
      ok: false,
      error: 'wrong-password',
    })
    expect(await ask('ana@exemplo.com', PASSWORD)).toEqual({ ok: false, error: 'email-taken' })
    await ask('eva2@exemplo.com', PASSWORD)

    expect((await browser.person()).user.email).toBe('eva@exemplo.com')

    const { token } = await readLastMail(sql, 'new-email-link')

    await new TestBrowser().visit((visit) => openEmailLink(visit, { token }))

    expect((await browser.person()).user.email).toBe('eva2@exemplo.com')
    expect((await readLastMail(sql, 'email-changed')).to).toBe('eva@exemplo.com')
  },
)

onSite('the second step asks for the phone, and a recovery code works once', async () => {
  const email = 'fabi@exemplo.com'
  const browser = await newPerson(email)
  const person = await browser.person()
  const started = await browser.visit((visit) => startTwoSteps(visit, person, PASSWORD))

  if (!started.ok) throw new Error(started.error)

  const key = new URL(started.value).searchParams.get('secret') ?? ''

  expect(
    await browser.visit((visit) => confirmTwoSteps(visit, person, '000000')),
  ).toMatchObject({ ok: false, error: 'wrong-code' })

  const code = readApp(key)
  const turnedOn = await browser.visit((visit) => confirmTwoSteps(visit, person, code))

  if (!turnedOn.ok) throw new Error(turnedOn.error)

  expect(turnedOn.value).toHaveLength(8)

  const enter = (second?: string) => {
    const other = new TestBrowser()

    return other.visit((visit) => signIn(visit, { email, password: PASSWORD, code: second }))
  }

  const [recovery = ''] = turnedOn.value

  expect(await enter()).toEqual({ ok: false, error: 'needs-code' })
  expect(await enter('000000')).toEqual({ ok: false, error: 'wrong-code' })
  expect(await enter(readApp(key))).toEqual({ ok: true, value: null })
  expect(await enter(recovery)).toEqual({ ok: true, value: null })
  expect(await enter(recovery)).toEqual({ ok: false, error: 'wrong-code' })

  const { token } = await sendEmailLink({ email, purpose: 'sign-in' }).then(() => {
    return readLastMail(sql, 'sign-in-link')
  })

  const follow = (second?: string) => {
    const other = new TestBrowser()

    return other.visit((visit) => openEmailLink(visit, { token, code: second }))
  }

  expect(await follow()).toEqual({ ok: false, error: 'needs-code' })
  expect(await follow('000000')).toEqual({ ok: false, error: 'wrong-code' })
  expect(await follow(readApp(key))).toMatchObject({ ok: true })

  const now = await browser.person()

  expect(await browser.visit((visit) => stopTwoSteps(visit, now, PASSWORD))).toEqual({
    ok: true,
    value: null,
  })
  expect(await enter()).toEqual({ ok: true, value: null })
})

onSite('signing out of the others leaves this browser open', async () => {
  const email = 'gil@exemplo.com'
  const here = await newPerson(email)
  const there = new TestBrowser()

  await there.visit((visit) => signIn(visit, { email, password: PASSWORD }))

  const accesses = await listAccesses(await here.person())

  expect(accesses.map(({ isCurrent }) => isCurrent)).toEqual([true, false])
  expect(accesses[0]?.place).toBe('Chrome no Windows')

  await leaveOthers(await here.person())

  expect(await there.findPerson()).toBeNull()
  expect(await here.findPerson()).not.toBeNull()

  await here.visit(signOut)

  expect(await here.findPerson()).toBeNull()
})

onSite('who only uses Google is told so, and codes are not sent without end', async () => {
  const browser = new TestBrowser()

  await browser.visit(signInWithGoogle)

  const email = (await browser.person()).user.email

  expect(await signUp(email)).toEqual({
    ok: false,
    error: 'google-account',
  })

  await signUp('hugo@exemplo.com')
  await sendCodeAgain('hugo@exemplo.com')
  await sendCodeAgain('hugo@exemplo.com')

  expect(await sendCodeAgain('hugo@exemplo.com')).toEqual({ ok: false, error: 'too-many' })
})

onSite('an account is only erased by who knows the password', async () => {
  const browser = await newPerson('iris@exemplo.com')
  const person = await browser.person()

  expect(await deleteAccount(person, null)).toEqual({ ok: false, error: 'wrong-password' })
  expect(await deleteAccount(person, PASSWORD)).toEqual({ ok: true, value: null })
  expect(await browser.findPerson()).toBeNull()
})

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
const STEP_MS = 30_000

/** The six digits an authenticator app shows now for a key (RFC 6238). */
const readApp = (key: string) => {
  const bits = Array.from(key, (letter) => LETTERS.indexOf(letter).toString(2).padStart(5, '0'))
  const bytes = bits.join('').match(/.{8}/g) ?? []
  const secret = Buffer.from(bytes.map((byte) => Number.parseInt(byte, 2)))
  const step = Buffer.alloc(8)

  step.writeBigUInt64BE(BigInt(Math.floor(Date.now() / STEP_MS)))

  const digest = createHmac('sha1', secret).update(step).digest()
  const start = digest.readUInt8(digest.length - 1) & 0xf
  const number = (digest.readUInt32BE(start) & 0x7f_ff_ff_ff) % 1_000_000

  return String(number).padStart(6, '0')
}
