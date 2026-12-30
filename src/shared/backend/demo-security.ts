import type { AccountBackend } from '#contract'

import { done, failed, isPassword, reach, sendMail, updateSession } from './demo-kit'
import type { DemoMail, DemoStore } from './demo-state'

/** Any six digits turn the second step on, except this one. */
const WRONG_CODE = '000000'

const RECOVERY_CODES = 8
const HALF = 4

/** What the authenticator app reads, by the camera or typed. */
const newKey = () => {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.charAt(byte % 32),
  ).join('')
}

const newKeyAddress = () => {
  return `otpauth://totp/Nelcota%20Skills:demo?secret=${newKey()}&issuer=Nelcota%20Skills`
}

const newRecoveryCode = () => {
  const code = newKey()
    .slice(0, HALF * 2)
    .toLowerCase()

  return `${code.slice(0, HALF)}-${code.slice(HALF)}`
}

type SecurityBackend = Pick<
  AccountBackend,
  | 'confirmTwoSteps'
  | 'connectGoogle'
  | 'disconnectGoogle'
  | 'renewRecoveryCodes'
  | 'startTwoSteps'
  | 'stopTwoSteps'
  | 'updateSkills'
>

const newRecoveryCodes = () => Array.from({ length: RECOVERY_CODES }, newRecoveryCode)

const MAX_ATTEMPTS = 5

type SecurityChange = NonNullable<DemoMail['change']>

/** Whoever owns the account hears of it, so that a stranger cannot do it in silence. */
const tell = (store: DemoStore, change: SecurityChange) => {
  const email = store.read().session?.account.email

  if (email !== undefined) sendMail(store, { kind: 'security-change', to: email, change })
}

export const createDemoSecurity = (store: DemoStore): SecurityBackend => {
  let attempts = 0

  const change = (part: { hasGoogle: boolean } | { hasTwoSteps: boolean }) => {
    updateSession(store, (session) => ({
      ...session,
      account: { ...session.account, ...part },
    }))
  }

  /** Does something only for who knows the password. */
  const withPassword = async <Value>(password: string, act: () => Value) => {
    const reached = await reach()

    if (!reached.ok) return reached

    return isPassword(store, password) ? done(act()) : failed('wrong-password')
  }

  const turn = (part: Parameters<typeof change>[0], kind: SecurityChange) => {
    return (password: string) => {
      return withPassword(password, () => {
        change(part)
        tell(store, kind)

        return null
      })
    }
  }

  return {
    connectGoogle: turn({ hasGoogle: true }, 'google-on'),
    disconnectGoogle: turn({ hasGoogle: false }, 'google-off'),
    startTwoSteps: (password) => withPassword(password, newKeyAddress),
    confirmTwoSteps: async (code) => {
      const reached = await reach()

      if (!reached.ok) return reached

      if (code === WRONG_CODE) {
        attempts += 1

        return failed(attempts >= MAX_ATTEMPTS ? 'too-many' : 'wrong-code')
      }

      attempts = 0
      change({ hasTwoSteps: true })
      tell(store, 'two-steps-on')

      return done(newRecoveryCodes())
    },
    stopTwoSteps: turn({ hasTwoSteps: false }, 'two-steps-off'),
    renewRecoveryCodes: (password) => {
      return withPassword(password, () => {
        tell(store, 'new-codes')

        return newRecoveryCodes()
      })
    },
    updateSkills: () => reach(),
  }
}
