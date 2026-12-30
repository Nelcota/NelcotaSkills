import { sql } from 'drizzle-orm'

import { addDays } from '#contract'
import { readConfig } from '#server/config'
import { openDatabase, tables } from '#server/database'

// Swedish writes a day as YYYY-MM-DD. The day turns at midnight in Brazil, wherever the server is.
const DAY = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' })

/** The day of a moment, for who is in Brazil. */
export const dayOf = (moment: Date) => DAY.format(moment)

/**
 * The day charges, refunds and receipts go by. On a developer's computer it may be ahead of the
 * real one; links and codes always expire by the real clock.
 */
export const readToday = async () => {
  const today = dayOf(new Date())

  if (!readConfig().IS_LOCAL) return today

  const [clock] = await openDatabase().select().from(tables.localClock)

  return addDays(today, clock?.daysAhead ?? 0)
}

/** Moves the calendar ahead, only on a developer's computer. */
export const moveClock = async (days: number) => {
  if (!readConfig().IS_LOCAL) throw new Error('The calendar moves only on a local site.')

  await openDatabase()
    .update(tables.localClock)
    .set({ daysAhead: sql`${tables.localClock.daysAhead} + ${days}` })
}
