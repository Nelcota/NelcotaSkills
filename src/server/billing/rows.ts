import { desc, eq, sql } from 'drizzle-orm'

import type { PaymentMethod, Receipt, Subscription } from '#contract'
import { openDatabase, type Store, tables } from '#server/database'

const { receipt, subscription } = tables

export type SubscriptionRow = typeof subscription.$inferSelect

export type ReceiptRow = typeof receipt.$inferSelect

export type PurchaseRow = typeof tables.purchase.$inferSelect

type MethodColumns = Pick<SubscriptionRow, 'cardDigits' | 'method'>

const toMethod = ({ method, cardDigits }: MethodColumns): PaymentMethod => {
  if (method === 'pix') return { kind: 'pix' }

  return { kind: 'card', lastDigits: cardDigits ?? '' }
}

export const toSubscription = (row: SubscriptionRow): Subscription => {
  const { status, plan, price, startedOn, nextChargeOn, usableUntil } = row
  const { refundUntil, graceUntil, nextPlan } = row

  return {
    status,
    plan,
    price,
    startedOn,
    nextChargeOn,
    usableUntil,
    refundUntil,
    graceUntil,
    nextPlan,
    method: toMethod(row),
  }
}

export const toReceipt = (row: ReceiptRow): Receipt => {
  const { id, paidOn, plan, total, refundedOn, periodEndsOn, nextChargeOn } = row
  const { discountCode, discount, payerName, payerDocument, payerEmail } = row

  return {
    id,
    paidOn,
    plan,
    total,
    refundedOn,
    periodEndsOn,
    nextChargeOn,
    discount: discountCode === null ? null : { code: discountCode, amount: discount },
    method: toMethod(row),
    payer: { name: payerName, document: payerDocument, email: payerEmail },
  }
}

export const findSubscription = async (userId: string, store: Store = openDatabase()) => {
  const [row] = await store.select().from(subscription).where(eq(subscription.userId, userId))

  return row ?? null
}

export const listReceipts = async (userId: string, store: Store = openDatabase()) => {
  return store
    .select()
    .from(receipt)
    .where(eq(receipt.userId, userId))
    .orderBy(desc(receipt.paidOn), desc(receipt.id))
}

/** One thing at a time for each person: two clicks, or a click and the job of the day. */
export const withTurn = async <Value>(
  userId: string,
  work: (store: Store) => Promise<Value>,
) => {
  return openDatabase().transaction(async (store) => {
    await store.execute(sql`select pg_advisory_xact_lock(hashtextextended(${userId}, 0))`)

    return work(store)
  })
}
