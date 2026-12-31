import type { Account, AccountBackend, EmailLinkPurpose, Session } from '#contract'

import { done, failed, isPassword, newToken, reach, sendMail } from './demo-kit'
import { createDemoSecurity } from './demo-security'
import { createDemoSettings } from './demo-settings'
import type { DemoMail, DemoState, DemoStore } from './demo-state'

/** Any six digits confirm the account, except these two. */
const WRONG_CODE = '000000'
const EXPIRED_CODE = '111111'

/** Addresses that always answer the same way, so every message can be seen. */
const TAKEN_EMAIL = 'tem@exemplo.com'
const GOOGLE_EMAIL = 'google@exemplo.com'

const MAX_SIGN_IN_ATTEMPTS = 5
const MAX_MAILS_OF_A_KIND = 3

const LINK_MAILS = {
  'confirm-account': 'confirm-account',
  'sign-in': 'sign-in-link',
  'new-password': 'new-password-link',
  'new-email': 'new-email-link',
} as const satisfies Record<EmailLinkPurpose, string>

/** Six digits, from 200000 on: never one of the codes that stand for an error. */
const newCode = () => {
  const [number = 0] = crypto.getRandomValues(new Uint16Array(1))

  return String(200_000 + number)
}

const newSession = (account: Partial<Account> & { email: string }): Session => ({
  account: { name: null, document: null, hasPassword: true, ...account },
  subscription: null,
  receipts: [],
  devices: [],
})

/** Saves the session under its account, so signing in again finds everything. */
const remember = (state: DemoState): DemoState => {
  if (state.session === null) return state

  const { email } = state.session.account
  const password = state.accounts[email]?.password ?? null

  return {
    ...state,
    accounts: { ...state.accounts, [email]: { password, session: state.session } },
  }
}

/** Any code opens the second step, except the wrong one. Null when there is nothing left to ask. */
const checkSecondStep = ({ account }: Session, code: string | undefined) => {
  if (account.hasTwoSteps !== true) return null

  if (code === undefined) return 'needs-code'

  return code === WRONG_CODE ? 'wrong-code' : null
}

const countMails = (store: DemoStore, email: string, kind: string) => {
  return store.read().mails.filter((mail) => mail.to === email && mail.kind === kind).length
}

const findLink = (store: DemoStore, token: string) => {
  const mail = store.read().mails.find((item) => item.secret === token)
  const purposes = ['confirm-account', 'sign-in', 'new-password', 'new-email'] as const
  const purpose = purposes.find((item) => LINK_MAILS[item] === mail?.kind)

  return mail === undefined || purpose === undefined ? null : { mail, purpose }
}

const spendLink = (store: DemoStore, token: string) => {
  store.update((state) => ({
    ...state,
    mails: state.mails.map((mail) =>
      mail.secret === token ? { ...mail, secret: null } : mail,
    ),
  }))
}

/** Opens an account. Whoever is signed in is saved first: it may be the same person. */
const enter = (store: DemoStore, account: Partial<Account> & { email: string }) => {
  store.update((state) => {
    const saved = remember(state)

    return {
      ...saved,
      session: saved.accounts[account.email]?.session ?? newSession(account),
    }
  })
}

/** Turns who signed up into an account. One confirmed already, by the link or the code, stays. */
const confirm = (store: DemoStore, email: string, password: string) => {
  if (store.read().accounts[email] !== undefined) {
    enter(store, { email })

    return
  }

  store.update((state) => {
    const session = newSession({ email })

    return {
      ...state,
      pending: null,
      session,
      accounts: { ...state.accounts, [email]: { password, session } },
    }
  })
}

const createSignUp = (
  store: DemoStore,
): Pick<AccountBackend, 'confirmEmail' | 'sendCodeAgain' | 'signUp'> => ({
  signUp: async (email) => {
    const reached = await reach(email)

    if (!reached.ok) return reached

    if (email === GOOGLE_EMAIL) return failed('google-account')

    if (email === TAKEN_EMAIL || store.read().accounts[email] !== undefined) {
      return failed('email-taken')
    }

    store.update((state) => ({ ...state, pending: { email } }))
    sendMail(store, { kind: 'confirm-account', to: email, secret: newCode() })

    return done(null)
  },
  confirmEmail: async ({ email, code, password }) => {
    const reached = await reach()

    if (!reached.ok) return reached

    if (code === WRONG_CODE) return failed('wrong-code')

    if (code === EXPIRED_CODE) return failed('expired-code')

    confirm(store, email, password)

    return done(null)
  },
  sendCodeAgain: async (email) => {
    const reached = await reach()

    if (!reached.ok) return reached

    if (countMails(store, email, 'confirm-account') >= MAX_MAILS_OF_A_KIND) {
      return failed('too-many')
    }

    sendMail(store, { kind: 'confirm-account', to: email, secret: newCode() })

    return done(null)
  },
})

const createSignIn = (
  store: DemoStore,
): Pick<AccountBackend, 'signIn' | 'signInWithGoogle' | 'signOut'> => {
  let attempts = 0

  return {
    signIn: async ({ email, password, code }) => {
      const reached = await reach(email)

      if (!reached.ok) return reached

      if (email === GOOGLE_EMAIL) return failed('google-account')

      const account = store.read().accounts[email]

      const answer =
        account?.password === password
          ? checkSecondStep(account.session, code)
          : 'wrong-credentials'

      if (answer !== null) {
        attempts += answer === 'needs-code' ? 0 : 1

        return failed(attempts >= MAX_SIGN_IN_ATTEMPTS ? 'too-many' : answer)
      }

      attempts = 0
      enter(store, { email })

      return done(null)
    },
    signInWithGoogle: async () => {
      const reached = await reach()

      if (!reached.ok) return reached

      enter(store, { email: GOOGLE_EMAIL, hasPassword: false })

      return done(null)
    },
    signOut: async () => {
      await Promise.resolve()
      store.update((state) => ({ ...remember(state), session: null }))
    },
  }
}

const withoutAccount = ({ accounts }: DemoState, email: string) => {
  return Object.fromEntries(Object.entries(accounts).filter(([key]) => key !== email))
}

/** Moves the whole account, password included, even when nobody is signed in here. */
const moveEmail = (store: DemoStore, from: string, to: string) => {
  const moved = remember(store.read())
  const account = moved.accounts[from]

  if (account === undefined) return

  const session = { ...account.session, account: { ...account.session.account, email: to } }
  const isSignedIn = moved.session?.account.email === from

  store.update(() => ({
    ...moved,
    session: isSignedIn ? session : moved.session,
    accounts: {
      ...withoutAccount(moved, from),
      [to]: { password: account.password, session },
    },
  }))
  sendMail(store, { kind: 'email-changed', to: from, reference: to })
}

/** Does what the link promises. The ones for a new password or account wait for the password. */
const followLink = (
  store: DemoStore,
  token: string,
  { mail, purpose }: { mail: DemoMail; purpose: EmailLinkPurpose },
) => {
  if (purpose === 'new-password' || purpose === 'confirm-account') return

  if (purpose === 'sign-in') enter(store, { email: mail.to })

  if (purpose === 'new-email' && mail.reference !== null) {
    moveEmail(store, mail.reference, mail.to)
  }

  spendLink(store, token)
}

const createPasswords = (
  store: DemoStore,
): Pick<AccountBackend, 'changeEmail' | 'setPassword'> => ({
  setPassword: async ({ token, password }) => {
    const reached = await reach()

    if (!reached.ok) return reached

    const link = findLink(store, token)

    if (link === null) return failed('expired-link')

    const email = link.mail.to

    // The message keeps showing its code, as a real one would.
    if (link.purpose === 'confirm-account') {
      confirm(store, email, password)

      return done(null)
    }

    // Saves whoever is signed in, so a password created from inside the account loses nothing.
    const { accounts } = remember(store.read())
    const account = accounts[email]

    if (account?.password === password) return failed('same-password')

    store.update((state) => {
      const session = account?.session ?? newSession({ email })
      const updated = { ...session, account: { ...session.account, hasPassword: true } }

      return {
        ...state,
        session: updated,
        accounts: { ...accounts, [email]: { password, session: updated } },
      }
    })
    spendLink(store, token)

    return done(null)
  },
  changeEmail: async ({ email, password }) => {
    const reached = await reach(email)

    if (!reached.ok) return reached

    if (email === TAKEN_EMAIL || store.read().accounts[email] !== undefined) {
      return failed('email-taken')
    }

    if (!isPassword(store, password)) return failed('wrong-password')

    const reference = store.read().session?.account.email

    sendMail(store, {
      kind: 'new-email-link',
      to: email,
      secret: newToken(),
      ...(reference === undefined ? {} : { reference }),
    })

    return done(null)
  },
})

const createLinks = (
  store: DemoStore,
): Pick<AccountBackend, 'openEmailLink' | 'sendEmailLink'> => ({
  sendEmailLink: async ({ email, purpose }) => {
    const reached = await reach(email)

    if (!reached.ok) return reached

    const kind = LINK_MAILS[purpose]

    if (countMails(store, email, kind) >= MAX_MAILS_OF_A_KIND) return failed('too-many')

    sendMail(store, { kind, to: email, secret: newToken() })

    return done(null)
  },
  openEmailLink: async ({ token }) => {
    const reached = await reach()

    if (!reached.ok) return reached

    const link = findLink(store, token)

    if (link === null) return failed('expired-link')

    const { mail, purpose } = link

    if (purpose === 'confirm-account' && store.read().pending?.email !== mail.to) {
      return failed('expired-link')
    }

    followLink(store, token, link)

    return done({ purpose, email: mail.to })
  },
})

const createData = (
  store: DemoStore,
): Pick<AccountBackend, 'deleteAccount' | 'exportData'> => ({
  exportData: async () => {
    const reached = await reach()

    if (!reached.ok) return reached

    return done(JSON.stringify(store.read().session, null, 2))
  },
  deleteAccount: async (password) => {
    const reached = await reach()

    if (!reached.ok) return reached

    const { session } = store.read()

    if (session === null) return done(null)

    const status = session.subscription?.status

    if (status === 'active' || status === 'past-due') return failed('active-subscription')

    if (password !== null && !isPassword(store, password)) return failed('wrong-password')

    const { email } = session.account

    store.update((state) => ({
      ...state,
      session: null,
      accounts: withoutAccount(state, email),
    }))
    sendMail(store, { kind: 'account-deleted', to: email })

    return done(null)
  },
})

export const createDemoAccount = (store: DemoStore): AccountBackend => ({
  ...createSignUp(store),
  ...createSignIn(store),
  ...createLinks(store),
  ...createPasswords(store),
  ...createData(store),
  ...createDemoSettings(store),
  ...createDemoSecurity(store),
})
