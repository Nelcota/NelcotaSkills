import { and, eq } from 'drizzle-orm'

import type { CardData, Plan, Receipt } from '#contract'
import type { SignedIn } from '#server/auth'
import { readToday } from '#server/clock'
import { type Store, tables } from '#server/database'
import { done, failed } from '#server/http'
import { sendMail, writeCanceledMail, writeEndedMail, writeRefundMail } from '#server/mail'
import { openGateway } from '#server/payment'

import { readDigits } from './checkout.ts'
import { canOrder } from './order.ts'
import { sendReceipt } from './pix.ts'
import { type Method, renew } from './renew.ts'
import {
  findSubscription,
  listReceipts,
  type SubscriptionRow,
  toReceipt,
  toSubscription,
  withTurn,
} from './rows.ts'

const { receipt, subscription } = tables

type Status = SubscriptionRow['status']

/** Changes the plan when it is in one of these situations; null says it is not. */
const change = async (
  userId: string,
  from: readonly Status[],
  next: (plan: SubscriptionRow) => Partial<SubscriptionRow>,
) => {
  return withTurn(userId, async (store) => {
    const plan = await findSubscription(userId, store)

    if (plan === null || !from.includes(plan.status)) return null

    const [changed] = await store
      .update(subscription)
      .set(next(plan))
      .where(eq(subscription.userId, userId))
      .returning()

    return changed ?? null
  })
}

/** It starts on the next charge: until then the plan already paid goes on. */
export const changePlan = async ({ user }: SignedIn, plan: Plan) => {
  const changed = await change(user.id, ['active'], (current) => ({
    nextPlan: current.plan === plan ? null : plan,
  }))

  return changed === null ? failed('unavailable') : done(null)
}

export const keepPlan = async ({ user }: SignedIn) => {
  const changed = await change(user.id, ['active'], () => ({ nextPlan: null }))

  return changed === null ? failed('unavailable') : done(null)
}

type MethodChange = { isRefused: boolean; receipt: Receipt | null }

/** With a payment late, the new way pays it at once. */
const useMethod = async (
  store: Store,
  userId: string,
  method: Method,
): Promise<MethodChange | null> => {
  const plan = await findSubscription(userId, store)

  if (plan === null || plan.status === 'ended') return null

  if (plan.status === 'past-due') {
    const paid = await renew(store, { plan, method, today: await readToday() })

    return { isRefused: paid === null, receipt: paid }
  }

  await store.update(subscription).set(method).where(eq(subscription.userId, userId))

  return { isRefused: false, receipt: null }
}

const payFromNowOn = async ({ user }: SignedIn, method: Method) => {
  const changed = await withTurn(user.id, (store) => useMethod(store, user.id, method))

  if (changed === null) return failed('unavailable')

  if (changed.isRefused) return failed('refused')

  await sendReceipt(user.email, changed.receipt)

  return done(null)
}

export const payWithPixFromNowOn = async (person: SignedIn) => {
  const outcome = await payFromNowOn(person, {
    method: 'pix',
    cardDigits: null,
    cardToken: null,
  })

  return outcome.ok ? outcome : failed('unavailable')
}

export const payWithCardFromNowOn = async (person: SignedIn, card: CardData) => {
  if (!(await canOrder(person.user.id))) return failed('unavailable')

  const cardToken = await openGateway().keepCard(card)

  if (cardToken === null) return failed('refused')

  return payFromNowOn(person, { method: 'card', cardToken, cardDigits: readDigits(card) })
}

export const stopRenewal = async ({ user }: SignedIn) => {
  const canceled = await change(user.id, ['active', 'past-due'], () => ({
    status: 'canceled',
    nextPlan: null,
    graceUntil: null,
  }))

  if (canceled === null) return failed('unavailable')

  // Canceled with a charge late: the days paid are over, so there is no date to promise.
  const mail =
    canceled.usableUntil < (await readToday())
      ? writeEndedMail()
      : writeCanceledMail(toSubscription(canceled))

  await sendMail({ kind: 'subscription-canceled', to: user.email, mail })

  return done(null)
}

/** Takes back the cancellation, while the time already paid is not over. */
export const renewAgain = async ({ user }: SignedIn) => {
  const today = await readToday()
  const changed = await change(user.id, ['canceled'], ({ usableUntil }) => {
    return usableUntil >= today ? { status: 'active' } : { status: 'ended' }
  })

  return changed?.status === 'active' ? done(null) : failed('unavailable')
}

/** Gives everything back within the first days, and ends the plan the same day. */
const refund = async (store: Store, userId: string, today: string) => {
  const [plan, [last]] = await Promise.all([
    findSubscription(userId, store),
    listReceipts(userId, store),
  ])
  const refundUntil = plan?.refundUntil ?? null
  const isInTime = refundUntil !== null && refundUntil >= today

  if (!isInTime || last === undefined || last.refundedOn !== null) return null

  const [refunded] = await store
    .update(receipt)
    .set({ refundedOn: today, nextChargeOn: null })
    .where(and(eq(receipt.id, last.id), eq(receipt.userId, userId)))
    .returning()

  await store
    .update(subscription)
    .set({ status: 'ended', refundUntil: null, nextPlan: null, graceUntil: null })
    .where(eq(subscription.userId, userId))
  // Last: if the company does not answer, nothing above stays written.
  await openGateway().refund(last.purchaseId)

  return refunded ?? null
}

export const askRefund = async ({ user }: SignedIn) => {
  const today = await readToday()
  const refunded = await withTurn(user.id, (store) => refund(store, user.id, today))

  if (refunded === null) return failed('too-late')

  const mail = writeRefundMail(toReceipt(refunded))

  await sendMail({ kind: 'refund', to: user.email, mail })

  return done(null)
}
