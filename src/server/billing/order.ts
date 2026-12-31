import { eq } from 'drizzle-orm'

import type { Order } from '#contract'
import { type SignedIn, TRIES } from '#server/auth'
import { type Store, tables } from '#server/database'
import { takeTurn } from '#server/limits'

import { quote } from './coupons.ts'
import { findSubscription } from './rows.ts'

const { purchase } = tables

const CPF_LENGTH = 11

/** Enough for who types a card wrong, too few to try stolen cards or every coupon. */
const ORDERS = { max: 10, minutes: TRIES.minutes } as const

export const canOrder = (userId: string) => takeTurn(`order:${userId}`, ORDERS)

/** Keeps the middle of a CPF or CNPJ, as the receipts print it. */
const maskDocument = (document: string) => {
  const digits = document.replaceAll(/\D/g, '')

  if (digits.length === CPF_LENGTH) return `***.${digits.slice(3, 6)}.${digits.slice(6, 9)}-**`

  return `**.${digits.slice(2, 5)}.${digits.slice(5, 8)}/****-**`
}

/** Whether there is a plan that renews, which nobody pays for twice. */
export const isPaying = async (userId: string, store: Store) => {
  const status = (await findSubscription(userId, store))?.status

  return status === 'active' || status === 'past-due'
}

type PurchaseMethod = Pick<
  typeof purchase.$inferInsert,
  'cardDigits' | 'cardToken' | 'expiresAt' | 'method'
>

/** Null for who already pays for a plan, or for a coupon that does not work. */
export const addPurchase = async (
  store: Store,
  { user }: SignedIn,
  order: Order,
  method: PurchaseMethod,
) => {
  if (await isPaying(user.id, store)) return null

  const price = await quote(order.plan, order.couponCode)

  if (price === null) return null

  const [row] = await store
    .insert(purchase)
    .values({
      id: crypto.randomUUID(),
      userId: user.id,
      email: user.email,
      plan: order.plan,
      name: order.name.trim(),
      document: maskDocument(order.document),
      ...price,
      ...method,
    })
    .returning()

  return row ?? null
}

export const setStatus = async (
  store: Store,
  id: string,
  status: 'expired' | 'refused' | 'waiting',
) => {
  await store.update(purchase).set({ status }).where(eq(purchase.id, id))
}
