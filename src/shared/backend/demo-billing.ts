import type {
  BillingBackend,
  CardData,
  Coupon,
  Order,
  PaymentMethod,
  PixStatus,
  Plan,
  Receipt,
  Session,
  Subscription,
} from '#contract'
import { addDays, addPeriod, discountOf, PLAN_PRICES } from '#contract'

import { done, failed, reach, sendMail, today, updateSession } from './demo-kit'
import type { DemoStore } from './demo-state'

/** The demo pays a Pix by itself after this long. */
const PIX_PAID_AFTER_MS = 6000
const PIX_LASTS_MS = 15 * 60 * 1000

const REFUND_DAYS = 7
const FIRST_RECEIPT = 128

const REFUSED_CARD = '4000000000000002'

const COUPONS: Record<string, Coupon & { yearlyOnly?: boolean; isExpired?: boolean }> = {
  NELCOTA10: { code: 'NELCOTA10', percent: 10 },
  ANUAL10: { code: 'ANUAL10', percent: 10, yearlyOnly: true },
  VENCIDO: { code: 'VENCIDO', percent: 10, isExpired: true },
}

const digitsOf = (text: string) => text.replaceAll(/\D/g, '')

/** Keeps the middle of a CPF or CNPJ, as the receipts print it. */
const maskDocument = (document: string) => {
  const digits = digitsOf(document)

  if (digits.length === 11) return `***.${digits.slice(3, 6)}.${digits.slice(6, 9)}-**`

  return `**.${digits.slice(2, 5)}.${digits.slice(5, 8)}/****-**`
}

const cardOf = ({ number }: CardData): PaymentMethod => ({
  kind: 'card',
  lastDigits: digitsOf(number).slice(-4),
})

const isRefused = ({ number }: CardData) => digitsOf(number) === REFUSED_CARD

const startSubscription = (plan: Plan, method: PaymentMethod): Subscription => {
  const startedOn = today()
  const nextChargeOn = addPeriod(startedOn, plan)

  return {
    status: 'active',
    plan,
    price: PLAN_PRICES[plan],
    startedOn,
    nextChargeOn,
    usableUntil: addDays(nextChargeOn, -1),
    refundUntil: addDays(startedOn, REFUND_DAYS),
    graceUntil: null,
    method,
    nextPlan: null,
  }
}

const buildReceipt = (session: Session, order: Order, method: PaymentMethod): Receipt => {
  const paidOn = today()
  const coupon = order.couponCode === null ? undefined : COUPONS[order.couponCode]
  const amount = coupon === undefined ? 0 : discountOf(order.plan, coupon.percent)
  const nextChargeOn = addPeriod(paidOn, order.plan)
  const number = String(FIRST_RECEIPT + session.receipts.length).padStart(6, '0')

  return {
    id: `${paidOn.slice(0, 4)}-${number}`,
    paidOn,
    plan: order.plan,
    total: PLAN_PRICES[order.plan] - amount,
    discount: coupon === undefined ? null : { code: coupon.code, amount },
    method,
    refundedOn: null,
    periodEndsOn: addDays(nextChargeOn, -1),
    nextChargeOn,
  }
}

const pay = (store: DemoStore, order: Order, method: PaymentMethod) => {
  const { session } = store.read()

  if (session === null) return

  const receipt = buildReceipt(session, order, method)

  updateSession(store, (current) => ({
    ...current,
    account: {
      ...current.account,
      name: order.name,
      document: maskDocument(order.document),
    },
    subscription: startSubscription(order.plan, method),
    receipts: [receipt, ...current.receipts],
  }))
  sendMail(store, { kind: 'receipt', to: session.account.email, reference: receipt.id })
}

const createCheckout = (
  store: DemoStore,
): Pick<BillingBackend, 'checkCoupon' | 'createPix' | 'payWithCard' | 'readPix'> => {
  let pix: { order: Order; createdAt: number } | null = null

  const readStatus = (): PixStatus => {
    if (pix === null) return 'expired'

    if (Date.now() - pix.createdAt < PIX_PAID_AFTER_MS) return 'waiting'

    // A name with "recusado" shows the bank refusing the charge.
    return pix.order.name.toLowerCase().includes('recusado') ? 'refused' : 'paid'
  }

  return {
    checkCoupon: async ({ code, plan }) => {
      const reached = await reach()

      if (!reached.ok) return reached

      if (code === 'SEMREDE') return failed('unavailable')

      const coupon = COUPONS[code]

      if (coupon === undefined) return failed('not-found')

      if (coupon.isExpired === true) return failed('expired')

      if (coupon.yearlyOnly === true && plan === 'monthly') return failed('yearly-only')

      return done({ code: coupon.code, percent: coupon.percent })
    },
    payWithCard: async ({ order, card }) => {
      const reached = await reach(order.name)

      if (!reached.ok) return reached

      if (isRefused(card)) return failed('refused')

      pay(store, order, cardOf(card))

      return done(null)
    },
    createPix: async (order) => {
      const reached = await reach(order.name)

      if (!reached.ok) return reached

      const createdAt = Date.now()

      pix = { order, createdAt }

      return done({
        code: '00020126580014br.gov.bcb.pix-DEMONSTRACAO-NELCOTASKILLS-6304ABCD',
        expiresAt: createdAt + PIX_LASTS_MS,
      })
    },
    readPix: async () => {
      await Promise.resolve()

      const status = readStatus()

      if (status === 'paid' && pix !== null) {
        const { order } = pix

        pix = null
        pay(store, order, { kind: 'pix' })
      }

      return done(status)
    },
  }
}

const updateSubscription = (store: DemoStore, change: Partial<Subscription>) => {
  updateSession(store, (session) => {
    if (session.subscription === null) return session

    return { ...session, subscription: { ...session.subscription, ...change } }
  })
}

const notifyByMail = (
  store: DemoStore,
  kind: 'refund' | 'renewal-notice' | 'subscription-canceled',
) => {
  const { session } = store.read()

  if (session === null) return

  const reference = session.receipts[0]?.id

  sendMail(store, {
    kind,
    to: session.account.email,
    ...(reference === undefined ? {} : { reference }),
  })
}

const createChanges = (
  store: DemoStore,
): Omit<BillingBackend, 'checkCoupon' | 'createPix' | 'payWithCard' | 'readPix'> => {
  const change = async (next: Partial<Subscription>) => {
    const reached = await reach()

    if (reached.ok) updateSubscription(store, next)

    return reached
  }

  return {
    changePlan: (plan) => change({ nextPlan: plan }),
    keepPlan: () => change({ nextPlan: null }),
    payWithPixFromNowOn: () =>
      change({ method: { kind: 'pix' }, status: 'active', graceUntil: null }),
    payWithCardFromNowOn: async (card) => {
      const reached = await reach()

      if (!reached.ok) return reached

      if (isRefused(card)) return failed('refused')

      updateSubscription(store, { method: cardOf(card), status: 'active', graceUntil: null })

      return done(null)
    },
    stopRenewal: async () => {
      const result = await change({ status: 'canceled', nextPlan: null })

      if (result.ok) notifyByMail(store, 'subscription-canceled')

      return result
    },
    askRefund: async () => {
      const reached = await reach()

      if (!reached.ok) return reached

      const refundUntil = store.read().session?.subscription?.refundUntil ?? null

      if (refundUntil === null || refundUntil < today()) return failed('too-late')

      updateSession(store, (session) => ({
        ...session,
        receipts: session.receipts.map((receipt, index) =>
          index === 0 ? { ...receipt, refundedOn: today(), nextChargeOn: null } : receipt,
        ),
      }))
      updateSubscription(store, { status: 'ended', refundUntil: null, nextPlan: null })
      notifyByMail(store, 'refund')

      return done(null)
    },
    renewAgain: () => change({ status: 'active' }),
  }
}

export const createDemoBilling = (store: DemoStore): BillingBackend => ({
  ...createCheckout(store),
  ...createChanges(store),
})
