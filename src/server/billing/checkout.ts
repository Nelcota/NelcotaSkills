import { and, desc, eq, isNull } from 'drizzle-orm'

import type { CardData, Order, PixCharge, PixStatus, Receipt } from '#contract'
import type { SignedIn } from '#server/auth'
import { readToday } from '#server/clock'
import { type Store, tables } from '#server/database'
import { done, failed } from '#server/http'
import { sendMail, writeReceiptMail } from '#server/mail'
import { openGateway } from '#server/payment'

import { quote } from './coupons.ts'
import { findSubscription, withTurn } from './rows.ts'
import { settle } from './settle.ts'

const { purchase } = tables

const PIX_LASTS_MS = 15 * 60 * 1000
const CPF_LENGTH = 11
const SHOWN_DIGITS = 4

/** Keeps the middle of a CPF or CNPJ, as the receipts print it. */
const maskDocument = (document: string) => {
  const digits = document.replaceAll(/\D/g, '')

  if (digits.length === CPF_LENGTH) return `***.${digits.slice(3, 6)}.${digits.slice(6, 9)}-**`

  return `**.${digits.slice(2, 5)}.${digits.slice(5, 8)}/****-**`
}

type PurchaseMethod = Pick<
  typeof purchase.$inferInsert,
  'cardDigits' | 'cardToken' | 'expiresAt' | 'method'
>

/** Null for who already has a plan that renews: nobody pays twice for the same thing. */
const addPurchase = async (
  store: Store,
  { user }: SignedIn,
  order: Order,
  method: PurchaseMethod,
) => {
  const current = await findSubscription(user.id, store)

  if (current?.status === 'active' || current?.status === 'past-due') return null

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

const setStatus = async (
  store: Store,
  id: string,
  status: 'expired' | 'refused' | 'waiting',
) => {
  await store.update(purchase).set({ status }).where(eq(purchase.id, id))
}

export const readDigits = ({ number }: CardData) => {
  return number.replaceAll(/\D/g, '').slice(-SHOWN_DIGITS)
}

export const payWithCard = async (
  person: SignedIn,
  { order, card }: { order: Order; card: CardData },
) => {
  const gateway = openGateway()
  const [today, cardToken] = await Promise.all([readToday(), gateway.keepCard(card)])

  if (cardToken === null) return failed('refused')

  const method = { method: 'card', cardToken, cardDigits: readDigits(card) } as const

  const outcome = await withTurn(person.user.id, async (store) => {
    const bought = await addPurchase(store, person, order, method)

    if (bought === null) return failed('unavailable')

    if ((await gateway.charge(bought)) !== 'paid') {
      await setStatus(store, bought.id, 'refused')

      return failed('refused')
    }

    return done(await settle(store, bought, today))
  })

  if (!outcome.ok) return outcome

  if (outcome.value !== null) {
    const { email } = person.user

    await sendMail({ kind: 'receipt', to: email, mail: writeReceiptMail(outcome.value) })
  }

  return done(null)
}

export const createPix = async (person: SignedIn, order: Order) => {
  const expiresAt = new Date(Date.now() + PIX_LASTS_MS)

  const bought = await withTurn(person.user.id, (store) => {
    return addPurchase(store, person, order, { method: 'pix', expiresAt })
  })

  if (bought === null) return failed('unavailable')

  const code = await openGateway().createPixCode(bought)

  return done<PixCharge>({ code, expiresAt: expiresAt.getTime() })
}

const findLastPix = async (store: Store, userId: string) => {
  const [row] = await store
    .select()
    .from(purchase)
    .where(
      and(eq(purchase.userId, userId), eq(purchase.method, 'pix'), isNull(purchase.renewsOn)),
    )
    .orderBy(desc(purchase.createdAt))
    .limit(1)

  return row ?? null
}

type PixAnswer = { status: PixStatus; receipt: Receipt | null }

const checkPix = async (store: Store, userId: string, today: string): Promise<PixAnswer> => {
  const last = await findLastPix(store, userId)

  if (last === null) return { status: 'expired', receipt: null }

  if (last.status !== 'waiting') return { status: last.status, receipt: null }

  const status = await openGateway().readPix(last)

  if (status === 'paid') return { status, receipt: await settle(store, last, today) }

  const isOver = last.expiresAt !== null && last.expiresAt < new Date()
  const next = status === 'waiting' && isOver ? 'expired' : status

  await setStatus(store, last.id, next)

  return { status: next, receipt: null }
}

/** How the last Pix is going. The first time it is seen paid, the plan starts. */
export const readPix = async ({ user }: SignedIn) => {
  const today = await readToday()
  const { status, receipt } = await withTurn(user.id, (store) => {
    return checkPix(store, user.id, today)
  })

  if (receipt !== null) {
    await sendMail({ kind: 'receipt', to: user.email, mail: writeReceiptMail(receipt) })
  }

  return done<PixStatus>(status)
}
