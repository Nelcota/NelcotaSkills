import { eq } from 'drizzle-orm'

import { authTables, openDatabase, tables } from '#server/database'

const { account, user } = authTables

/** One spelling for each address, so the same person never has two accounts. */
export const cleanEmail = (email: string) => email.trim().toLowerCase()

/** The person with this address, and the ways they have to get in. */
export const findAccount = async (email: string) => {
  const rows = await openDatabase()
    .select({ user, provider: account.providerId, password: account.password })
    .from(user)
    .leftJoin(account, eq(account.userId, user.id))
    .where(eq(user.email, cleanEmail(email)))

  const [first] = rows

  if (first === undefined) return null

  return {
    ...first.user,
    hasGoogle: rows.some(({ provider }) => provider === 'google'),
    passwordHash: rows.find(({ provider }) => provider === 'credential')?.password ?? null,
  }
}

/** A person with no way in yet: the caller gives them one. */
export const createPerson = async (email: string, isVerified: boolean) => {
  const id = crypto.randomUUID()

  await openDatabase().transaction(async (store) => {
    await store
      .insert(user)
      .values({ id, name: '', email: cleanEmail(email), emailVerified: isVerified })
    await store.insert(tables.customer).values({ userId: id })
  })

  return id
}

export const verifyEmail = async (userId: string) => {
  await openDatabase().update(user).set({ emailVerified: true }).where(eq(user.id, userId))
}
