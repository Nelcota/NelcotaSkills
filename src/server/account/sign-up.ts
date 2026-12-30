import {
  createLink,
  getAuth,
  keepCookies,
  openSession,
  savePassword,
  type Visit,
} from '#server/auth'
import { done, failed } from '#server/http'
import { clearLimit, takeTurn } from '#server/limits'
import { sendMail, writeConfirmMail } from '#server/mail'

import { cleanEmail, createPerson, findAccount } from './find-account.ts'

const MAILS = { max: 3, minutes: 15 } as const

/** A code to type and a link to open, in one message. Either confirms the address. */
const sendCode = async (email: string, userId: string) => {
  if (!(await takeTurn(`confirm-mail:${email}`, MAILS))) return false

  const [code, token] = await Promise.all([
    getAuth().api.createVerificationOTP({ body: { email, type: 'email-verification' } }),
    createLink({ purpose: 'confirm-account', email, userId }),
  ])

  await sendMail({
    kind: 'confirm-account',
    to: email,
    mail: writeConfirmMail({ to: email, code, token }),
  })

  return true
}

type Credentials = { email: string; password: string }

/**
 * An address that nobody confirmed is not of anybody yet: the last one to sign up with it sets
 * the password, and only who reads its e-mail gets in.
 */
export const signUp = async (credentials: Credentials) => {
  const email = cleanEmail(credentials.email)
  const existing = await findAccount(email)

  if (existing?.emailVerified === true) {
    return failed(existing.passwordHash === null ? 'google-account' : 'email-taken')
  }

  const userId = existing?.id ?? (await createPerson(email, false))

  await savePassword(userId, credentials.password)
  await sendCode(email, userId)

  return done(null)
}

export const sendCodeAgain = async (address: string) => {
  const email = cleanEmail(address)
  const person = await findAccount(email)

  if (person === null || person.emailVerified) return done(null)

  return (await sendCode(email, person.id)) ? done(null) : failed('too-many')
}

/** Why the library refused a code, in the words of the screens. */
const readCodeProblem = (error: unknown) => {
  const isWrong = error instanceof Error && error.message === 'Invalid OTP'

  return isWrong ? 'wrong-code' : 'expired-code'
}

export const confirmEmail = async (visit: Visit, input: { email: string; code: string }) => {
  const email = cleanEmail(input.email)

  try {
    const answer = await getAuth().api.verifyEmailOTP({
      body: { email, otp: input.code },
      headers: visit.headers,
      returnHeaders: true,
    })

    keepCookies(visit, answer)
  } catch (error) {
    return failed(readCodeProblem(error))
  }

  const person = await findAccount(email)

  if (person !== null) await openSession(visit, person.id)

  await clearLimit(`confirm-mail:${email}`)

  return done(null)
}
