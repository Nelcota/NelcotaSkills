import { desc, eq } from 'drizzle-orm'

import type { LocalMail } from '#contract'
import { dayOf } from '#server/clock'
import { readConfig } from '#server/config'
import { openDatabase, tables } from '#server/database'

const NEWEST = 60

const { localMail } = tables

/** The messages this computer kept instead of sending. On the real site there are none. */
export const listLocalMails = async (): Promise<LocalMail[]> => {
  if (!readConfig().IS_LOCAL) return []

  const rows = await openDatabase()
    .select()
    .from(localMail)
    .orderBy(desc(localMail.createdAt))
    .limit(NEWEST)

  return rows.map(({ id, kind, sentTo, subject, createdAt }) => ({
    id,
    kind,
    to: sentTo,
    subject,
    sentOn: dayOf(createdAt),
  }))
}

export const readLocalMail = async (id: string) => {
  if (!readConfig().IS_LOCAL) return null

  const [mail] = await openDatabase().select().from(localMail).where(eq(localMail.id, id))

  return mail?.html ?? null
}
