import { and, eq, inArray, lte, sql } from 'drizzle-orm'

import { addDays, readSettings, type Settings } from '#contract'
import { cleanUp } from '#server/cleanup'
import { readToday } from '#server/clock'
import { authTables, openDatabase, type Store, tables } from '#server/database'
import { describeError } from '#server/http'
import {
  sendMail,
  writeEndedMail,
  writeFailedMail,
  writeReceiptMail,
  writeRenewalMail,
} from '#server/mail'

import { nextPriceOf, renew } from './renew.ts'
import { findSubscription, type SubscriptionRow, toSubscription, withTurn } from './rows.ts'

const { billingDay, customer, subscription } = tables
const { user } = authTables

/** How long before a charge the person hears of it. */
const NOTICE_DAYS = 5
const GRACE_DAYS = 7
/** Days after the first refusal in which the bank is asked again. */
const RETRY_DAYS = [2, 4, 6] as const

type Letter = () => Promise<void>

type Case = {
  plan: SubscriptionRow
  email: string
  settings: Partial<Settings>
  day: string
}

const update = async (store: Store, userId: string, change: Partial<SubscriptionRow>) => {
  await store.update(subscription).set(change).where(eq(subscription.userId, userId))
}

const remind = async (store: Store, { plan, email, settings, day }: Case) => {
  const { nextChargeOn, userId, remindedFor } = plan
  const wantsIt = readSettings({ settings }).hasChargeReminder

  if (!wantsIt || remindedFor === nextChargeOn) return null

  if (addDays(day, NOTICE_DAYS) < nextChargeOn) return null

  await update(store, userId, { remindedFor: nextChargeOn })

  const mail = writeRenewalMail(toSubscription(plan), nextPriceOf(plan))

  return () => sendMail({ kind: 'renewal-notice', to: email, mail })
}

/** Charges what is due. The first refusal starts the days of grace, and says so. */
const charge = async (store: Store, { plan, email, day }: Case): Promise<Letter | null> => {
  const receipt = await renew(store, { plan, method: plan, today: day })

  if (receipt !== null) {
    return () => sendMail({ kind: 'receipt', to: email, mail: writeReceiptMail(receipt) })
  }

  if (plan.status === 'past-due') return null

  const graceUntil = addDays(day, GRACE_DAYS)
  const { method } = toSubscription(plan)

  await update(store, plan.userId, { status: 'past-due', graceUntil })

  const mail = writeFailedMail({ graceUntil, price: nextPriceOf(plan), method })

  return () => sendMail({ kind: 'payment-failed', to: email, mail })
}

const careForLate = async (store: Store, late: Case): Promise<Letter | null> => {
  const { plan, email, day } = late

  if (plan.graceUntil !== null && plan.graceUntil < day) {
    await update(store, plan.userId, { status: 'ended', nextPlan: null })

    return () => sendMail({ kind: 'subscription-ended', to: email, mail: writeEndedMail() })
  }

  const isRetryDay = RETRY_DAYS.some((days) => addDays(plan.nextChargeOn, days) === day)

  return isRetryDay ? charge(store, late) : null
}

const careFor = async (store: Store, one: Case): Promise<Letter | null> => {
  const { plan, day } = one

  if (plan.status === 'past-due') return careForLate(store, one)

  if (plan.status !== 'active') return null

  return plan.nextChargeOn <= day ? charge(store, one) : remind(store, one)
}

/** Looks at the plan again inside its turn: the person may have changed it a moment ago. */
const careForPerson = async (userId: string, day: string) => {
  const letter = await withTurn(userId, async (store) => {
    const [plan, [person]] = await Promise.all([
      findSubscription(userId, store),
      store
        .select({ email: user.email, settings: customer.settings })
        .from(user)
        .innerJoin(customer, eq(customer.userId, user.id))
        .where(eq(user.id, userId)),
    ])

    if (plan === null || person === undefined) return null

    return careFor(store, { ...person, plan, day })
  })

  await letter?.()
}

/** One at a time, so a day with many charges leaves the database free for who is on the site. */
const careForAll = async (userIds: readonly string[], day: string, index = 0) => {
  const userId = userIds[index]

  if (userId === undefined) return

  // One plan with a problem does not stop the others. It is looked at again the next day.
  await careForPerson(userId, day).catch((error: unknown) => {
    console.error(`billing failed for one plan on ${day}\n  ${describeError(error)}`)
  })
  await careForAll(userIds, day, index + 1)
}

const runDay = async (day: string) => {
  const people = await openDatabase()
    .select({ userId: subscription.userId })
    .from(subscription)
    .where(
      and(
        inArray(subscription.status, ['active', 'past-due']),
        lte(subscription.nextChargeOn, addDays(day, NOTICE_DAYS)),
      ),
    )

  await careForAll(
    people.map(({ userId }) => userId),
    day,
  )
}

/** Any number, the same for every process that takes care of the days. */
const LOCK = 7_216_431

const findLastDay = async (store: Store) => {
  const [row] = await store
    .select({ day: sql<string | null>`max(${billingDay.day})::text` })
    .from(billingDay)

  return row?.day ?? null
}

/** One day after the other: a charge refused on one is tried again on another. */
const runUntil = async (store: Store, lastDay: string, today: string) => {
  if (lastDay >= today) return

  const day = addDays(lastDay, 1)

  await runDay(day)
  await store.insert(billingDay).values({ day })
  await runUntil(store, day, today)
}

/**
 * Takes care of every day since the last one that was: reminders, charges, second tries and
 * endings. Called whenever somebody opens the site, it does the work once a day.
 */
export const runWaitingDays = async () => {
  const today = await readToday()

  if ((await findLastDay(openDatabase())) === today) return

  await openDatabase().transaction(async (store) => {
    // Somebody else is already at it: waiting would hold a connection the work may need.
    const [turn] = await store.execute<{ isMine: boolean }>(
      sql`select pg_try_advisory_xact_lock(${LOCK}) as "isMine"`,
    )

    if (turn?.isMine !== true) return

    await runUntil(store, (await findLastDay(store)) ?? addDays(today, -1), today)
    await cleanUp()
  })
}

/** The same, without making who opened the site wait for the charges of everybody. */
export const startWaitingDays = () => {
  runWaitingDays().catch((error: unknown) => {
    console.error(`the work of the day failed\n  ${describeError(error)}`)
  })
}
