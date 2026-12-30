import type { CommonFailure, Outcome, Session } from '#contract'
import { toDay } from '#contract'

import type { DemoMail, DemoStore } from './demo-state'

const LATENCY_MS = 700

/** Typed in any message or name, it makes the demo answer as a server that is down. */
const DOWN_WORD = 'fora-do-ar'

export const done = <Value>(value: Value) => ({ ok: true, value }) as const

export const failed = <Failure extends string>(error: Failure) =>
  ({ ok: false, error }) as const

/** Waits like a network would, and fails like one: with no connection, or when asked to. */
export const reach = async (hint = ''): Promise<Outcome<null>> => {
  await new Promise((resolve) => {
    setTimeout(resolve, LATENCY_MS)
  })

  const failure = findFailure(hint)

  return failure === null ? done(null) : failed(failure)
}

const findFailure = (hint: string): CommonFailure | null => {
  if (!navigator.onLine) return 'offline'

  return hint.includes(DOWN_WORD) ? 'unavailable' : null
}

export const today = () => toDay(new Date())

const newId = () => crypto.randomUUID()

/** Puts a message in the demo's inbox, newest first, and gives back the secret it carries. */
export const sendMail = (
  store: DemoStore,
  mail: Pick<DemoMail, 'kind' | 'to'> & {
    secret?: string
    reference?: string
    ticket?: DemoMail['ticket']
    change?: DemoMail['change']
  },
) => {
  const { kind, to, secret = null, reference = null, ticket = null, change = null } = mail

  store.update((state) => ({
    ...state,
    mails: [
      { id: newId(), kind, to, sentOn: today(), secret, reference, ticket, change, news: null },
      ...state.mails,
    ],
  }))
}

export const newToken = () => newId()

/** Changes the signed-in person's data; with nobody signed in it does nothing. */
export const updateSession = (store: DemoStore, change: (session: Session) => Session) => {
  store.update((state) => {
    if (state.session === null) return state

    return { ...state, session: change(state.session) }
  })
}

export const isPassword = (store: DemoStore, password: string) => {
  const { session, accounts } = store.read()
  const saved = session === null ? null : (accounts[session.account.email]?.password ?? null)

  return saved === null || saved === password
}
