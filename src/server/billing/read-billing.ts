import type { Subscription } from '#contract'

import { findSubscription, listReceipts, toReceipt, toSubscription } from './rows.ts'

export const readBilling = async (userId: string) => {
  const [subscription, receipts] = await Promise.all([
    findSubscription(userId),
    listReceipts(userId),
  ])

  return {
    subscription: subscription === null ? null : toSubscription(subscription),
    receipts: receipts.map(toReceipt),
  }
}

/** Whether the paid skills are given to this person today. */
export const canUsePaid = (subscription: Subscription | null, today: string) => {
  if (subscription === null) return false

  const { status, usableUntil, graceUntil } = subscription

  if (status === 'active') return true

  if (status === 'canceled') return usableUntil >= today

  return status === 'past-due' && graceUntil !== null && graceUntil >= today
}
