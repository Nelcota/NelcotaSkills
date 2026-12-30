import { eq } from 'drizzle-orm'

import type { EmailLinkPurpose } from '#contract'
import {
  createLink,
  findLink,
  hasSamePassword,
  openAccount,
  openSession,
  provePassword,
  savePassword,
  type SignedIn,
  spendLink,
  type Visit,
} from '#server/auth'
import { authTables, openDatabase } from '#server/database'
import { done, failed } from '#server/http'
import { clearLimit, takeTurn } from '#server/limits'
import { sendMail, writeAddressMail, writeLinkMail } from '#server/mail'

import { cleanEmail, findAccount, verifyEmail } from './find-account.ts'

const MAILS = { max: 3, minutes: 15 } as const

type LinkRequest = { email: string; purpose: 'new-password' | 'sign-in' }

/** Says the same for an address with an account and one without, and counts both. */
export const sendEmailLink = async ({ email: address, purpose }: LinkRequest) => {
  const email = cleanEmail(address)

  if (!(await takeTurn(`${purpose}-mail:${email}`, MAILS))) return failed('too-many')

  const person = await findAccount(email)

  if (person === null) return done(null)

  const kind = `${purpose}-link` as const
  const token = await createLink({ purpose, email, userId: person.id })

  await sendMail({ kind, to: email, mail: writeLinkMail({ kind, to: email, token }) })

  return done(null)
}

const moveEmail = async (userId: string, email: string) => {
  const { user } = authTables
  const [before] = await openDatabase().select().from(user).where(eq(user.id, userId))

  if (before === undefined || (await findAccount(email)) !== null) return false

  await openDatabase()
    .update(user)
    .set({ email, emailVerified: true })
    .where(eq(user.id, userId))
  // The old address hears of it, in case it was somebody else.
  await sendMail({ kind: 'email-changed', to: before.email, mail: writeAddressMail(email) })

  return true
}

type Opening = { token: string; code?: string | undefined }

/** Who opened the message owns the address: the link lets them in, or asks for the second step. */
const enterByLink = async (visit: Visit, { token, code }: Opening, email: string) => {
  const person = await findAccount(email)

  if (person === null) return 'expired-link'

  const problem = await openAccount(visit, person, code)

  if (problem !== null) return problem

  // Used up only now: a wrong code does not waste the link.
  if ((await spendLink(token)) === null) return 'expired-link'

  await verifyEmail(person.id)

  return null
}

type Link = NonNullable<Awaited<ReturnType<typeof findLink>>>

const followLink = async (visit: Visit, opening: Opening, link: Link & { userId: string }) => {
  const { purpose, email, userId } = link

  if (purpose === 'new-password') return null

  if (purpose !== 'new-email') return enterByLink(visit, opening, email)

  if ((await spendLink(opening.token)) === null) return 'expired-link'

  return (await moveEmail(userId, email)) ? null : 'expired-link'
}

/** Does what the link is for. The one for a new password waits for the password. */
export const openEmailLink = async (visit: Visit, opening: Opening) => {
  const link = await findLink(opening.token)
  const userId = link?.userId ?? null

  if (link === null || userId === null) return failed('expired-link')

  const problem = await followLink(visit, opening, { ...link, userId })

  if (problem !== null) return failed(problem)

  const { purpose, email } = link

  return done<{ purpose: EmailLinkPurpose; email: string }>({ purpose, email })
}

type NewPassword = Opening & { password: string }

export const setPassword = async (visit: Visit, { password, ...opening }: NewPassword) => {
  const link = await findLink(opening.token)
  const userId = link?.userId ?? null

  if (userId === null || link?.purpose !== 'new-password') return failed('expired-link')

  if (await hasSamePassword(userId, password)) return failed('same-password')

  const proof: Visit = { headers: visit.headers, cookies: [] }
  const problem = await enterByLink(proof, opening, link.email)

  if (problem !== null) return failed(problem)

  // Closes every session, the one of the proof too: this browser gets a new one.
  await savePassword(userId, password)
  await clearLimit(`sign-in:${link.email}`)
  await openSession(visit, userId)

  return done(null)
}

export const changeEmail = async (
  { user }: SignedIn,
  input: { email: string; password: string },
) => {
  const email = cleanEmail(input.email)

  if (!(await provePassword(user.id, input.password))) return failed('wrong-password')

  if ((await findAccount(email)) !== null) return failed('email-taken')

  if (!(await takeTurn(`new-email-mail:${user.id}`, MAILS))) return done(null)

  const token = await createLink({ purpose: 'new-email', email, userId: user.id })

  await sendMail({
    kind: 'new-email-link',
    to: email,
    mail: writeLinkMail({ kind: 'new-email-link', to: email, token }),
  })

  return done(null)
}
