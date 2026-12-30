import { and, eq, gte, sql } from 'drizzle-orm'

import { openDatabase, tables } from '#server/database'

type Limit = {
  /** How many times it can be done before it has to wait. */
  max: number
  minutes: number
}

const { rateLimit } = tables

/**
 * Counts one more time, and says whether it still can be done. One statement, so that many at the
 * same moment are all counted.
 */
export const takeTurn = async (key: string, { max, minutes }: Limit) => {
  const resetsAt = sql`now() + make_interval(mins => ${minutes})`
  const isOver = sql`${rateLimit.resetsAt} <= now()`

  const [row] = await openDatabase()
    .insert(rateLimit)
    .values({ key, count: 1, resetsAt })
    .onConflictDoUpdate({
      target: rateLimit.key,
      set: {
        count: sql`case when ${isOver} then 1 else ${rateLimit.count} + 1 end`,
        resetsAt: sql`case when ${isOver} then ${resetsAt} else ${rateLimit.resetsAt} end`,
      },
    })
    .returning({ count: rateLimit.count })

  return row !== undefined && row.count <= max
}

/** Whether the turns are already spent, without spending one. */
export const isOverLimit = async (key: string, max: number) => {
  const rows = await openDatabase()
    .select({ key: rateLimit.key })
    .from(rateLimit)
    .where(
      and(
        eq(rateLimit.key, key),
        gte(rateLimit.count, max),
        sql`${rateLimit.resetsAt} > now()`,
      ),
    )

  return rows.length > 0
}

/** Forgets the turns, after one that went well. */
export const clearLimit = async (key: string) => {
  await openDatabase().delete(rateLimit).where(eq(rateLimit.key, key))
}
