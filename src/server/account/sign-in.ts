import {
  getAuth,
  isPassword,
  keepCookies,
  openAccount,
  openSession,
  TRIES,
  type Visit,
} from '#server/auth'
import { readConfig } from '#server/config'
import { authTables, openDatabase } from '#server/database'
import { done, failed } from '#server/http'
import { clearLimit, isOverLimit, takeTurn } from '#server/limits'

import { cleanEmail, createPerson, findAccount } from './find-account.ts'

type Credentials = {
  email: string
  password: string
  code?: string | undefined
}

const keyOf = (email: string) => `sign-in:${email}`

/** What to say of a wrong try, which was already counted. */
const refuse = async (key: string) => {
  return failed((await isOverLimit(key, TRIES.max)) ? 'too-many' : 'wrong-credentials')
}

/** An address nobody confirmed does not open: it answers as if there was no account. */
const findConfirmed = async (email: string) => {
  const found = await findAccount(email)

  return found?.emailVerified === true ? found : null
}

export const signIn = async (visit: Visit, typed: Credentials) => {
  const email = cleanEmail(typed.email)
  const { password, code } = typed
  const key = keyOf(email)

  // Counted before it is looked at, so that many passwords at the same moment get no more tries.
  if (!(await takeTurn(key, TRIES))) return failed('too-many')

  const person = await findConfirmed(email)

  if (person === null) {
    // Takes as long as a real comparison, so the wait does not tell who has an account.
    await isPassword(null, password)

    return refuse(key)
  }

  if (person.passwordHash !== null && !(await isPassword(person.passwordHash, password))) {
    return refuse(key)
  }

  await clearLimit(key)

  if (person.passwordHash === null) return failed('google-account')

  const problem = await openAccount(visit, person, code)

  return problem === null ? done(null) : failed(problem)
}

export const signOut = async (visit: Visit) => {
  const answer = await getAuth().api.signOut({ headers: visit.headers, returnHeaders: true })

  keepCookies(visit, answer)

  return done(null)
}

const LOCAL_GOOGLE_EMAIL = 'google@exemplo.com'

/**
 * Until the company has its own key at Google, a developer's computer gets in as an example
 * person. The real site answers that Google is unavailable.
 */
export const signInWithGoogle = async (visit: Visit) => {
  if (!readConfig().IS_LOCAL) return failed('unavailable')

  const existing = await findAccount(LOCAL_GOOGLE_EMAIL)
  const userId = existing?.id ?? (await createPerson(LOCAL_GOOGLE_EMAIL, true))

  if (existing === null) await addGoogle(userId)

  await openSession(visit, userId)

  return done(null)
}

export const addGoogle = async (userId: string) => {
  await openDatabase()
    .insert(authTables.account)
    .values({
      id: crypto.randomUUID(),
      accountId: `local-${userId}`,
      providerId: 'google',
      userId,
    })
    .onConflictDoNothing()
}
