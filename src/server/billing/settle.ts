import { eq, sql } from 'drizzle-orm'

import { addDays, addPeriod, PLAN_PRICES } from '#contract'
import { type Store, tables } from '#server/database'

import { findSubscription, type PurchaseRow, type SubscriptionRow, toReceipt } from './rows.ts'

const { customer, paymentNotice, purchase, receipt, subscription } = tables

const REFUND_DAYS = 7
const NUMBER_LENGTH = 6

const newReceiptId = async (store: Store, paidOn: string) => {
  const [row] = await store
    .select({ number: sql<string>`nextval('receipt_number')::text` })
    .from(sql`(select 1) as one`)

  return `${paidOn.slice(0, 4)}-${(row?.number ?? '').padStart(NUMBER_LENGTH, '0')}`
}

type Days = { paidOn: string; nextChargeOn: string }

const addReceipt = async (store: Store, paid: PurchaseRow, { paidOn, nextChargeOn }: Days) => {
  const [row] = await store
    .insert(receipt)
    .values({
      id: await newReceiptId(store, paidOn),
      userId: paid.userId,
      purchaseId: paid.id,
      paidOn,
      plan: paid.plan,
      total: paid.total,
      discountCode: paid.couponCode,
      discount: paid.discount,
      method: paid.method,
      cardDigits: paid.cardDigits,
      periodEndsOn: addDays(nextChargeOn, -1),
      nextChargeOn,
      payerName: paid.name,
      payerDocument: paid.document,
      payerEmail: paid.email,
    })
    .returning()

  if (row === undefined) throw new Error('The receipt was not written.')

  return row
}

/** What goes on from the plan of before when it renews. A new one starts with days to give up. */
const carryOn = (before: SubscriptionRow | null, { plan }: PurchaseRow, paidOn: string) => {
  if (before === null) {
    const refundUntil = addDays(paidOn, REFUND_DAYS)

    return { price: PLAN_PRICES[plan], startedOn: paidOn, refundUntil }
  }

  const { price, startedOn, refundUntil } = before

  return { price: before.plan === plan ? price : PLAN_PRICES[plan], startedOn, refundUntil }
}

type Start = { paid: PurchaseRow; before: SubscriptionRow | null; days: Days }

const startOrRenew = async (store: Store, { paid, before, days }: Start) => {
  const { userId, plan, method, cardDigits, cardToken } = paid
  const { paidOn, nextChargeOn } = days

  if (userId === null) return

  const next = {
    ...carryOn(before, paid, paidOn),
    status: 'active',
    plan,
    nextChargeOn,
    usableUntil: addDays(nextChargeOn, -1),
    graceUntil: null,
    method,
    cardDigits,
    cardToken,
    nextPlan: null,
  } as const

  await store
    .insert(subscription)
    .values({ userId, ...next })
    .onConflictDoUpdate({ target: subscription.userId, set: next })
}

/**
 * Turns a payment into a receipt and a plan, all of it or nothing. The company may tell of the
 * same payment again: the second time finds it done and changes nothing.
 */
export const settle = async (store: Store, paid: PurchaseRow, paidOn: string) => {
  const isNew = await store
    .insert(paymentNotice)
    .values({ id: `paid:${paid.id}`, purchaseId: paid.id })
    .onConflictDoNothing()
    .returning()

  if (isNew.length === 0) return null

  await store.update(purchase).set({ status: 'paid' }).where(eq(purchase.id, paid.id))

  const { renewsOn, userId } = paid
  const isRenewal = renewsOn !== null && userId !== null
  const before = isRenewal ? await findSubscription(userId, store) : null
  // A renewal covers the period from the day it was due, even when it is paid some days later.
  const nextChargeOn = addPeriod(renewsOn ?? paidOn, paid.plan, before?.startedOn)
  const days = { paidOn, nextChargeOn }

  await startOrRenew(store, { paid, before, days })

  if (paid.renewsOn === null && paid.userId !== null) {
    await store
      .update(customer)
      .set({ name: paid.name, document: paid.document })
      .where(eq(customer.userId, paid.userId))
  }

  return toReceipt(await addReceipt(store, paid, days))
}
