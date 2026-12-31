import { and, eq } from 'drizzle-orm'

import { PLAN_PRICES, type Receipt } from '#contract'
import { authTables, type Store, tables } from '#server/database'
import { openGateway } from '#server/payment'

import type { PurchaseRow, SubscriptionRow } from './rows.ts'
import { settle } from './settle.ts'

const { customer, purchase } = tables
const { user } = authTables

export type Method = Pick<SubscriptionRow, 'cardDigits' | 'cardToken' | 'method'>

/** What the next charge costs: the price of who already pays it, or the one of the plan asked for. */
export const nextPriceOf = ({ plan, nextPlan, price }: SubscriptionRow) => {
  return nextPlan === null || nextPlan === plan ? price : PLAN_PRICES[nextPlan]
}

const findPayer = async (store: Store, userId: string) => {
  const [row] = await store
    .select({ email: user.email, name: customer.name, document: customer.document })
    .from(user)
    .innerJoin(customer, eq(customer.userId, user.id))
    .where(eq(user.id, userId))

  if (row === undefined) throw new Error('Nobody pays for this plan.')

  return { email: row.email, name: row.name ?? '', document: row.document ?? '' }
}

/** One purchase for each day a plan is due: trying again uses the same one. */
const openPurchase = async (
  store: Store,
  plan: SubscriptionRow,
  method: Method,
): Promise<PurchaseRow> => {
  const { userId, nextChargeOn: renewsOn } = plan
  const columns = {
    method: method.method,
    cardDigits: method.cardDigits,
    cardToken: method.cardToken,
  }

  const [row] = await store
    .insert(purchase)
    .values({
      id: crypto.randomUUID(),
      userId,
      renewsOn,
      plan: plan.nextPlan ?? plan.plan,
      total: nextPriceOf(plan),
      ...(await findPayer(store, userId)),
      ...columns,
    })
    .onConflictDoUpdate({ target: [purchase.userId, purchase.renewsOn], set: columns })
    .returning()

  if (row === undefined) throw new Error('The renewal was not written.')

  return row
}

type Renewal = {
  plan: SubscriptionRow
  method: Method
  today: string
}

/** Charges the period that is due. Null when the bank refuses. */
export const renew = async (
  store: Store,
  { plan, method, today }: Renewal,
): Promise<Receipt | null> => {
  const due = await openPurchase(store, plan, method)

  if ((await openGateway().charge(due)) === 'paid') return settle(store, due, today)

  await store
    .update(purchase)
    .set({ status: 'refused' })
    .where(and(eq(purchase.id, due.id), eq(purchase.status, 'waiting')))

  return null
}
