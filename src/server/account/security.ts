import { and, eq } from 'drizzle-orm'

import { getAuth, keepCookies, provePassword, type SignedIn, type Visit } from '#server/auth'
import { readToday } from '#server/clock'
import { readConfig } from '#server/config'
import { authTables, openDatabase } from '#server/database'
import { done, failed } from '#server/http'
import { clearLimit, isOverLimit, takeTurn } from '#server/limits'
import { type SecurityChange, sendMail, writeSecurityMail } from '#server/mail'
import { formatDay } from '#shared/format'

import { describePlace } from './accesses.ts'
import { addGoogle } from './sign-in.ts'

const CODE_TRIES = { max: 5, minutes: 15 } as const

/** Whoever owns the account hears of it, so that a stranger cannot do it in silence. */
const tell = async ({ user, session }: SignedIn, change: SecurityChange) => {
  const { place } = describePlace(session.userAgent ?? null)
  const day = formatDay(await readToday())

  await sendMail({
    kind: 'security-change',
    to: user.email,
    mail: writeSecurityMail({ to: user.email, change, place, day }),
  })
}

export const connectGoogle = async (person: SignedIn, password: string) => {
  if (!(await provePassword(person.user.id, password))) return failed('wrong-password')

  if (!readConfig().IS_LOCAL) return failed('unavailable')

  await addGoogle(person.user.id)
  await tell(person, 'google-on')

  return done(null)
}

/** It takes a password, so there is always another way in. */
export const disconnectGoogle = async (person: SignedIn, password: string) => {
  const { account } = authTables
  const { id } = person.user

  if (!(await provePassword(id, password))) return failed('wrong-password')

  await openDatabase()
    .delete(account)
    .where(and(eq(account.userId, id), eq(account.providerId, 'google')))
  await tell(person, 'google-off')

  return done(null)
}

/** Answers what the authenticator app reads: the address of the QR code, with the key in it. */
export const startTwoSteps = async (visit: Visit, person: SignedIn, password: string) => {
  if (!(await provePassword(person.user.id, password))) return failed('wrong-password')

  const answer = await getAuth().api.enableTwoFactor({
    body: { password, method: 'totp' },
    headers: visit.headers,
  })

  if (answer.method !== 'totp') throw new Error('The second step came without a key.')

  return done(answer.totpURI)
}

export const confirmTwoSteps = async (visit: Visit, person: SignedIn, code: string) => {
  const { api } = getAuth()
  const { id } = person.user
  const key = `two-steps:${id}`

  if (await isOverLimit(key, CODE_TRIES.max)) return failed('too-many')

  try {
    const answer = await api.verifyTOTP({
      body: { code },
      headers: visit.headers,
      returnHeaders: true,
    })

    keepCookies(visit, answer)
  } catch {
    await takeTurn(key, CODE_TRIES)

    return failed((await isOverLimit(key, CODE_TRIES.max)) ? 'too-many' : 'wrong-code')
  }

  const { backupCodes } = await api.viewBackupCodes({ body: { userId: id } })

  await clearLimit(key)
  await tell(person, 'two-steps-on')

  return done(backupCodes)
}

export const stopTwoSteps = async (visit: Visit, person: SignedIn, password: string) => {
  if (!(await provePassword(person.user.id, password))) return failed('wrong-password')

  const answer = await getAuth().api.disableTwoFactor({
    body: { password },
    headers: visit.headers,
    returnHeaders: true,
  })

  keepCookies(visit, answer)
  await tell(person, 'two-steps-off')

  return done(null)
}

export const renewRecoveryCodes = async (visit: Visit, person: SignedIn, password: string) => {
  if (!(await provePassword(person.user.id, password))) return failed('wrong-password')

  const { backupCodes } = await getAuth().api.generateBackupCodes({
    body: { password },
    headers: visit.headers,
  })

  await tell(person, 'new-codes')

  return done(backupCodes)
}
