import { afterEach, beforeEach, expect, jest, test } from 'bun:test'

import type { Outcome } from '#contract'

import { createDemoAccount } from './demo-account'
import { createDemoBilling } from './demo-billing'
import { createDemoStore, type DemoMail } from './demo-state'

const EMAIL = 'ana@exemplo.com'
const NEW_EMAIL = 'ana@novo.com'
const PASSWORD = 'uma senha longa'

const CARD = { number: '4242 4242 4242 4242', expiry: '12/30', securityCode: '123' }
const ORDER = {
  plan: 'monthly',
  name: 'Ana Souza',
  document: '529.982.247-25',
  couponCode: null,
} as const

/** Lets the demo's latency pass at once. */
const settle = async <Value, Failure extends string>(
  answer: Promise<Outcome<Value, Failure>>,
) => {
  jest.runAllTimers()

  return answer
}

const createDemo = () => {
  const store = createDemoStore()
  const account = createDemoAccount(store)

  const secretOf = (kind: DemoMail['kind']) => {
    return store.read().mails.find((mail) => mail.kind === kind)?.secret ?? ''
  }

  const signUp = async () => {
    await settle(account.signUp(EMAIL))
    await settle(
      account.confirmEmail({
        email: EMAIL,
        password: PASSWORD,
        code: secretOf('confirm-account'),
      }),
    )
  }

  const subscribe = () => {
    return settle(createDemoBilling(store).payWithCard({ order: ORDER, card: CARD }))
  }

  return { store, account, secretOf, signUp, subscribe }
}

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  jest.useRealTimers()

  localStorage.clear()
})

test('signing up sends a code, and the code opens the session', async () => {
  const { store, account, secretOf } = createDemo()

  expect(await settle(account.signUp(EMAIL))).toEqual({
    ok: true,
    value: null,
  })
  expect(store.read().session).toBeNull()
  expect(secretOf('confirm-account')).toMatch(/^\d{6}$/)

  await settle(
    account.confirmEmail({
      email: EMAIL,
      password: PASSWORD,
      code: secretOf('confirm-account'),
    }),
  )

  expect(store.read().session?.account.email).toBe(EMAIL)
})

test('the button of the message confirms too, and works once', async () => {
  const { store, account, secretOf } = createDemo()

  await settle(account.signUp(EMAIL))

  const code = secretOf('confirm-account')

  expect(await settle(account.openEmailLink({ token: code }))).toEqual({
    ok: true,
    value: { purpose: 'confirm-account', email: EMAIL },
  })
  expect(store.read().session).toBeNull()

  await settle(account.setPassword({ token: code, password: PASSWORD }))

  expect(store.read().session?.account.email).toBe(EMAIL)
  expect((await settle(account.openEmailLink({ token: code }))).ok).toBe(false)

  // The code typed afterwards, in the tab left open, keeps the password.
  await settle(account.confirmEmail({ email: EMAIL, password: PASSWORD, code }))
  await account.signOut()

  expect((await settle(account.signIn({ email: EMAIL, password: PASSWORD }))).ok).toBe(true)
})

test('a wrong or expired code opens nothing', async () => {
  const { store, account } = createDemo()

  await settle(account.signUp(EMAIL))

  expect(
    await settle(account.confirmEmail({ email: EMAIL, password: PASSWORD, code: '000000' })),
  ).toEqual({
    ok: false,
    error: 'wrong-code',
  })
  expect(
    await settle(account.confirmEmail({ email: EMAIL, password: PASSWORD, code: '111111' })),
  ).toEqual({
    ok: false,
    error: 'expired-code',
  })
  expect(store.read().session).toBeNull()
})

test('wrong passwords are refused, and the fifth asks to wait', async () => {
  const { store, account, signUp } = createDemo()

  await signUp()
  await account.signOut()

  const signIn = (password: string) => settle(account.signIn({ email: EMAIL, password }))

  for (let attempt = 1; attempt < 5; attempt += 1) {
    expect(await signIn('errada')).toEqual({ ok: false, error: 'wrong-credentials' })
  }

  expect(await signIn('errada')).toEqual({ ok: false, error: 'too-many' })
  expect(await signIn(PASSWORD)).toEqual({ ok: true, value: null })
  expect(store.read().session?.account.email).toBe(EMAIL)
})

test('a link or a new password opened while signed in keeps the subscription', async () => {
  const { store, account, secretOf, signUp, subscribe } = createDemo()

  await signUp()
  await subscribe()

  await settle(account.sendEmailLink({ email: EMAIL, purpose: 'sign-in' }))
  await settle(account.openEmailLink({ token: secretOf('sign-in-link') }))

  expect(store.read().session?.subscription?.status).toBe('active')
  expect(secretOf('sign-in-link')).toBe('')

  await settle(account.sendEmailLink({ email: EMAIL, purpose: 'new-password' }))

  const token = secretOf('new-password-link')

  expect(await settle(account.setPassword({ token, password: PASSWORD }))).toEqual({
    ok: false,
    error: 'same-password',
  })

  await settle(account.setPassword({ token, password: 'outra senha longa' }))

  expect(store.read().session?.subscription?.status).toBe('active')
})

test('a new e-mail moves the account with its password, even from outside it', async () => {
  const { store, account, secretOf, signUp, subscribe } = createDemo()

  await signUp()
  await subscribe()
  await settle(account.changeEmail({ email: NEW_EMAIL, password: PASSWORD }))
  await account.signOut()
  await settle(account.openEmailLink({ token: secretOf('new-email-link') }))

  expect(store.read().mails[0]).toMatchObject({
    kind: 'email-changed',
    to: EMAIL,
    reference: NEW_EMAIL,
  })
  expect(await settle(account.signIn({ email: EMAIL, password: PASSWORD }))).toEqual({
    ok: false,
    error: 'wrong-credentials',
  })

  await settle(account.signIn({ email: NEW_EMAIL, password: PASSWORD }))

  expect(store.read().session?.account.email).toBe(NEW_EMAIL)
  expect(store.read().session?.subscription?.status).toBe('active')
})

test('an account with a running subscription cannot be deleted', async () => {
  const { store, account, signUp, subscribe } = createDemo()

  await signUp()
  await subscribe()

  expect(await settle(account.deleteAccount(PASSWORD))).toEqual({
    ok: false,
    error: 'active-subscription',
  })

  await settle(createDemoBilling(store).stopRenewal())

  expect(await settle(account.deleteAccount('errada'))).toEqual({
    ok: false,
    error: 'wrong-password',
  })

  await settle(account.deleteAccount(PASSWORD))

  expect(store.read().session).toBeNull()
  expect(store.read().accounts).toEqual({})
  expect(store.read().mails[0]?.kind).toBe('account-deleted')
})

test('what is read stays the same object until something changes, and survives a reload', async () => {
  const { store, account, signUp } = createDemo()

  await signUp()

  const session = store.read().session

  await settle(account.exportData())

  expect(store.read().session).toBe(session)

  await account.signOut()

  expect(store.read().session).not.toBe(session)
  expect(createDemoStore().read()).toEqual(store.read())
})
