import { createLink, getAuth, openSession, savePassword, type Visit } from '#server/auth'
import { done, failed } from '#server/http'
import { clearLimit, takeTurn } from '#server/limits'
import { sendMail, writeConfirmMail } from '#server/mail'

import { cleanEmail, createPerson, findAccount } from './find-account.ts'

const MAILS = { max: 3, minutes: 15 } as const

/** A code to type and a link to open, in one message. Either confirms the address. */
export const sendCode = async (email: string, userId: string) => {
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

/**
 * An address that nobody confirmed is not of anybody yet, and anybody can type it. So the password
 * is not kept here: it comes again with the code or the link, from who reads that e-mail.
 */
export const signUp = async (address: string) => {
  const email = cleanEmail(address)
  const existing = await findAccount(email)

  if (existing?.emailVerified === true) {
    return failed(existing.passwordHash === null ? 'google-account' : 'email-taken')
  }

  const userId = existing?.id ?? (await createPerson(email, false))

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

type Confirmation = { email: string; code: string; password: string }

export const confirmEmail = async (visit: Visit, input: Confirmation) => {
  const email = cleanEmail(input.email)
  const person = await findAccount(email)

  // Confirmed already, by the link: the code is not another way in.
  if (person === null || person.emailVerified) return failed('expired-code')

  try {
    await getAuth().api.verifyEmailOTP({
      body: { email, otp: input.code },
      headers: visit.headers,
    })
  } catch (error) {
    return failed(readCodeProblem(error))
  }

  await savePassword(person.id, input.password)
  await openSession(visit, person.id)
  await clearLimit(`confirm-mail:${email}`)

  return done(null)
}
