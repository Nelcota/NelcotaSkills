import { and, desc, eq, isNull } from 'drizzle-orm'

import type { Order, PixCharge, PixStatus, Receipt } from '#contract'
import type { SignedIn } from '#server/auth'
import { readToday } from '#server/clock'
import { openDatabase, type Store, tables } from '#server/database'
import { done, failed } from '#server/http'
import { sendMail, writeReceiptMail } from '#server/mail'
import { openGateway } from '#server/payment'

import { addPurchase, canOrder, setStatus } from './order.ts'
import { type PurchaseRow, withTurn } from './rows.ts'
import { settle } from './settle.ts'

const { purchase } = tables

const PIX_LASTS_MS = 15 * 60 * 1000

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

type PaidPix = { paid: PurchaseRow; receipt: Receipt | null }

const closePix = async (store: Store, last: PurchaseRow): Promise<PaidPix | null> => {
  if ((await openGateway().closePix(last)) === 'paid') {
    return { paid: last, receipt: await settle(store, last, await readToday()) }
  }

  await setStatus(store, last.id, 'expired')

  return null
}

/**
 * Before anything else is paid for, or the account is erased: ends the Pix that was waiting. One
 * paid a moment ago starts its plan instead, so what somebody paid is never lost or paid twice.
 */
export const closeOpenPix = async (store: Store, userId: string) => {
  const last = await findLastPix(store, userId)

  return last?.status === 'waiting' ? closePix(store, last) : null
}

/** Nothing for a payment that was settled before: its message went out then. */
export const sendReceipt = async (to: string, receipt: Receipt | null) => {
  if (receipt === null) return

  await sendMail({ kind: 'receipt', to, mail: writeReceiptMail(receipt) })
}

export const createPix = async (person: SignedIn, order: Order) => {
  const { id, email } = person.user

  if (!(await canOrder(id))) return failed('unavailable')

  const expiresAt = new Date(Date.now() + PIX_LASTS_MS)
  const { before, bought } = await withTurn(id, async (store) => {
    const closed = await closeOpenPix(store, id)

    // The page asks how it is going right after, and hears that it is paid.
    if (closed !== null) return { before: closed, bought: closed.paid }

    return {
      before: null,
      bought: await addPurchase(store, person, order, { method: 'pix', expiresAt }),
    }
  })

  await sendReceipt(email, before?.receipt ?? null)

  if (bought === null) return failed('unavailable')

  const code = await openGateway().createPixCode(bought)

  return done<PixCharge>({ code, expiresAt: expiresAt.getTime() })
}

const isOver = ({ expiresAt }: PurchaseRow) => expiresAt !== null && expiresAt < new Date()

type PixAnswer = { status: PixStatus; receipt: Receipt | null }

const endPix = async (store: Store, last: PurchaseRow): Promise<PixAnswer> => {
  const closed = await closePix(store, last)

  if (closed === null) return { status: 'expired', receipt: null }

  return { status: 'paid', receipt: closed.receipt }
}

const checkPix = async (store: Store, userId: string): Promise<PixAnswer> => {
  const last = await findLastPix(store, userId)

  if (last === null) return { status: 'expired', receipt: null }

  if (last.status !== 'waiting') return { status: last.status, receipt: null }

  const status = await openGateway().readPix(last)

  // Paid, or too late to be: ending it says which of the two, even in the last second.
  if (status === 'paid' || (status === 'waiting' && isOver(last))) return endPix(store, last)

  await setStatus(store, last.id, status)

  return { status, receipt: null }
}

/** How the last Pix is going. The first time it is seen paid, the plan starts. */
export const readPix = async ({ user }: SignedIn) => {
  const { status, receipt } = await withTurn(user.id, (store) => checkPix(store, user.id))

  await sendReceipt(user.email, receipt)

  return done<PixStatus>(status)
}

/** Who paid and closed the page finds the plan started when they come back. */
export const settleOpenPix = async (person: SignedIn) => {
  const last = await findLastPix(openDatabase(), person.user.id)

  if (last?.status === 'waiting') await readPix(person)
}
