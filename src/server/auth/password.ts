import { and, eq, isNull, ne, sql } from 'drizzle-orm'

import { authTables, openDatabase, tables } from '#server/database'
import { clearLimit, takeTurn } from '#server/limits'

import { getAuth } from './auth.ts'

export const TRIES = { max: 5, minutes: 15 } as const

const { account, session } = authTables
const { emailLink } = tables

/** The hash of the password, or null for who only signs in with Google. */
export const findPassword = async (userId: string) => {
  const [row] = await openDatabase()
    .select({ hash: account.password })
    .from(account)
    .where(and(eq(account.userId, userId), eq(account.providerId, 'credential')))

  return row?.hash ?? null
}

/** Compares even when there is nothing to compare with, so both take the same time. */
export const isPassword = async (hash: string | null, password: string) => {
  const context = await getAuth().$context

  if (hash !== null) return context.password.verify({ hash, password })

  await context.password.hash(password)

  return false
}

/**
 * Whether who is signed in knows the password. After too many wrong ones, the right one does not
 * pass either for a while. The try counts before it is looked at: many at once get no more.
 */
export const provePassword = async (userId: string, password: string) => {
  const key = `password:${userId}`

  if (!(await takeTurn(key, TRIES))) return false

  if (!(await isPassword(await findPassword(userId), password))) return false

  await clearLimit(key)

  return true
}

export const hasSamePassword = async (userId: string, password: string) => {
  return isPassword(await findPassword(userId), password)
}

/**
 * Sets or changes the password. Every browser where the account was open has to sign in again, and
 * the links that were waiting in some mailbox stop working.
 */
export const savePassword = async (userId: string, password: string) => {
  const context = await getAuth().$context
  const hash = await context.password.hash(password)
  const isNew = (await findPassword(userId)) === null

  await openDatabase().transaction(async (store) => {
    if (isNew) {
      await store.insert(account).values({
        id: crypto.randomUUID(),
        accountId: userId,
        providerId: 'credential',
        userId,
        password: hash,
      })
    }

    await store
      .update(account)
      .set({ password: hash })
      .where(and(eq(account.userId, userId), eq(account.providerId, 'credential')))
    await store.delete(session).where(eq(session.userId, userId))
    await store
      .update(emailLink)
      .set({ usedAt: sql`now()` })
      .where(and(eq(emailLink.userId, userId), isNull(emailLink.usedAt)))
  })
}

/** Closes the account everywhere, or everywhere but here. */
export const closeSessions = async (userId: string, exceptToken = '') => {
  await openDatabase()
    .delete(session)
    .where(and(eq(session.userId, userId), ne(session.token, exceptToken)))
}
