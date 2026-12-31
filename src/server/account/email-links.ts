import { and, eq } from 'drizzle-orm'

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
import { sendCode } from './sign-up.ts'

const MAILS = { max: 3, minutes: 15 } as const

type LinkRequest = { email: string; purpose: 'new-password' | 'sign-in' }

/** Says the same for an address with an account and one without, and counts both. */
export const sendEmailLink = async ({ email: address, purpose }: LinkRequest) => {
  const email = cleanEmail(address)

  if (!(await takeTurn(`${purpose}-mail:${email}`, MAILS))) return failed('too-many')

  const person = await findAccount(email)

  if (person === null) return done(null)

  // Nobody confirmed this address yet: that comes first, with a password of who reads it.
  if (!person.emailVerified) {
    await sendCode(email, person.id)

    return done(null)
  }

  const kind = `${purpose}-link` as const
  const token = await createLink({ purpose, email, userId: person.id })

  await sendMail({ kind, to: email, mail: writeLinkMail({ kind, to: email, token }) })

  return done(null)
}

/** Whether somebody proved to own the address. Only having typed it does not take it. */
const isTaken = async (email: string) => (await findAccount(email))?.emailVerified === true

const moveEmail = async (userId: string, email: string) => {
  const { user } = authTables
  const [before] = await openDatabase().select().from(user).where(eq(user.id, userId))

  if (before === undefined || (await isTaken(email))) return false

  await openDatabase().transaction(async (store) => {
    await store.delete(user).where(and(eq(user.email, email), eq(user.emailVerified, false)))
    await store.update(user).set({ email, emailVerified: true }).where(eq(user.id, userId))
  })
  // The old address hears of it, in case it was somebody else.
  await sendMail({ kind: 'email-changed', to: before.email, mail: writeAddressMail(email) })

  return true
}

type Opening = { token: string; code?: string | undefined }

type OwnedLink = NonNullable<Awaited<ReturnType<typeof findLink>>> & { userId: string }

/** Who opened the message owns the address: the link lets them in, or asks for the second step. */
const enterByLink = async (visit: Visit, { token, code }: Opening, link: OwnedLink) => {
  const person = await findAccount(link.email)

  // The address may have gone to somebody else since the message was sent.
  if (person?.id !== link.userId) return 'expired-link'

  const problem = await openAccount(visit, person, code)

  if (problem !== null) return problem

  // Used up only now: a wrong code does not waste the link.
  if ((await spendLink(token)) === null) return 'expired-link'

  await verifyEmail(person.id)

  return null
}

const waitsForPassword = ({ purpose }: { purpose: EmailLinkPurpose }) => {
  return purpose === 'new-password' || purpose === 'confirm-account'
}

const followLink = async (visit: Visit, opening: Opening, link: OwnedLink) => {
  const { purpose, email, userId } = link

  if (waitsForPassword(link)) return null

  if (purpose !== 'new-email') return enterByLink(visit, opening, link)

  if ((await spendLink(opening.token)) === null) return 'expired-link'

  return (await moveEmail(userId, email)) ? null : 'expired-link'
}

/** A link still good, with the person it was sent to. */
const findOwnedLink = async (token: string): Promise<OwnedLink | null> => {
  const link = await findLink(token)
  const userId = link?.userId ?? null

  return link === null || userId === null ? null : { ...link, userId }
}

/**
 * Does what the link is for. The ones for a new password and for a new account wait for the
 * password: whoever asked for the message may not be who reads it.
 */
export const openEmailLink = async (visit: Visit, opening: Opening) => {
  const link = await findOwnedLink(opening.token)

  if (link === null) return failed('expired-link')

  const problem = await followLink(visit, opening, link)

  if (problem !== null) return failed(problem)

  const { purpose, email } = link

  return done<{ purpose: EmailLinkPurpose; email: string }>({ purpose, email })
}

type NewPassword = Opening & { password: string }

export const setPassword = async (visit: Visit, { password, ...opening }: NewPassword) => {
  const link = await findOwnedLink(opening.token)

  if (link === null || !waitsForPassword(link)) return failed('expired-link')

  const { userId } = link

  if (link.purpose === 'new-password' && (await hasSamePassword(userId, password))) {
    return failed('same-password')
  }

  const proof: Visit = { headers: visit.headers, cookies: [] }
  const problem = await enterByLink(proof, opening, link)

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

  if (await isTaken(email)) return failed('email-taken')

  if (!(await takeTurn(`new-email-mail:${user.id}`, MAILS))) return done(null)

  const token = await createLink({ purpose: 'new-email', email, userId: user.id })

  await sendMail({
    kind: 'new-email-link',
    to: email,
    mail: writeLinkMail({ kind: 'new-email-link', to: email, token }),
  })

  return done(null)
}
