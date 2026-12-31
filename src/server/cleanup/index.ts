import { and, eq, lt, sql } from 'drizzle-orm'

import { authTables, openDatabase, tables } from '#server/database'

const { session, user, verification } = authTables
const { deviceRequest, emailLink, rateLimit } = tables

const yesterday = sql`now() - interval '1 day'`
/** Long enough for who left the code for later, and signing up again is always possible. */
const lastWeek = sql`now() - interval '7 days'`
/** As /seus-dados says: the law asks for the places of access to be kept this long. */
const sixMonthsAgo = sql`now() - interval '6 months'`

/**
 * Forgets what only mattered for a while: tries, links, codes, sessions that are over, and the
 * addresses somebody typed and nobody confirmed. Anybody can add to these tables, so without this
 * they would grow for ever.
 */
export const cleanUp = async () => {
  const database = openDatabase()

  await Promise.all([
    database.delete(rateLimit).where(lt(rateLimit.resetsAt, yesterday)),
    database.delete(emailLink).where(lt(emailLink.expiresAt, yesterday)),
    database.delete(deviceRequest).where(lt(deviceRequest.expiresAt, yesterday)),
    database.delete(session).where(lt(session.expiresAt, sixMonthsAgo)),
    database.delete(verification).where(lt(verification.expiresAt, yesterday)),
    database
      .delete(user)
      .where(and(eq(user.emailVerified, false), lt(user.createdAt, lastWeek))),
  ])
}
