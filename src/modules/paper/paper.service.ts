import {
  type Account,
  addDays,
  type PaymentMethod,
  type Receipt,
  type Session,
  type Subscription,
} from '#shared/backend'
import { documentKind, formatDay, formatMoney } from '#shared/format'
import { t } from '#shared/i18n'

import type { Paper, PaperClause, PaperLine, PaperRow } from './paper.types'

const REFUND_DAYS = 7

const personOf = ({ name, document, email }: Pick<Account, 'document' | 'email' | 'name'>) => {
  const lines = [
    name,
    document === null ? null : `${documentKind(document)} ${document}`,
    email,
  ]

  return lines.filter((line) => line !== null)
}

const methodOf = (method: PaymentMethod) => {
  if (method.kind === 'pix') return t('billing.pix')

  return t('billing.card', { digits: method.lastDigits })
}

const minus = (cents: number) => t('paper.minus', { amount: formatMoney(cents) })

const linesOf = ({ plan, paidOn, periodEndsOn, total, discount, refundedOn }: Receipt) => {
  const amount = total + (discount?.amount ?? 0)
  const period = {
    start: formatDay(paidOn, 'numeric'),
    end: formatDay(periodEndsOn, 'numeric'),
  }
  const lines: PaperLine[] = [
    {
      what: t(plan === 'yearly' ? 'paper.yearly' : 'paper.monthly'),
      period: t('paper.periodValue', period),
      amount: formatMoney(amount),
    },
  ]

  if (discount !== null) {
    const percent = Math.round((discount.amount / amount) * 100)

    lines.push({
      what: t('paper.coupon', { code: discount.code }),
      period: t('paper.couponPeriod', { percent }),
      amount: minus(discount.amount),
    })
  }

  if (refundedOn !== null) {
    lines.push({
      what: t('paper.refund'),
      period: t('paper.refundPeriod'),
      amount: minus(total),
    })
  }

  return lines
}

const receiptFacts = ({ paidOn, method, nextChargeOn }: Receipt): PaperRow[] => [
  { label: t('paper.paidOn'), value: formatDay(paidOn) },
  { label: t('paper.method'), value: methodOf(method) },
  {
    label: t('paper.nextCharge'),
    value: nextChargeOn === null ? t('paper.none') : formatDay(nextChargeOn),
  },
]

const refundOf = (refundedOn: string | null) => {
  if (refundedOn === null) return null

  const day = formatDay(refundedOn)

  return { title: t('paper.refundedOn', { day }), text: t('paper.refundedText') }
}

export const buildReceipt = (receipt: Receipt, account: Account): Paper => {
  const isRefunded = receipt.refundedOn !== null

  return {
    title: t('paper.receipt'),
    id: receipt.id,
    company: t('paper.receivedBy'),
    person: { label: t('paper.paidBy'), lines: personOf(receipt.payer ?? account) },
    refund: refundOf(receipt.refundedOn),
    lines: linesOf(receipt),
    total: {
      label: t(isRefunded ? 'paper.totalRefunded' : 'paper.total'),
      value: formatMoney(isRefunded ? 0 : receipt.total),
    },
    facts: receiptFacts(receipt),
    clauses: [],
    acceptance: null,
    note: t('paper.receiptNote'),
  }
}

const clause = (title: string, text: string): PaperClause => ({
  title,
  strong: null,
  text,
  gap: null,
})

const clausesOf = ({ plan, startedOn }: Subscription): PaperClause[] => {
  const day = formatDay(addDays(startedOn, REFUND_DAYS))

  return [
    clause(t('paper.includedTitle'), t('paper.includedText')),
    {
      title: t('paper.renewalTitle'),
      strong: t(plan === 'yearly' ? 'paper.renewalYearly' : 'paper.renewalMonthly'),
      text: t('paper.renewalText'),
      gap: null,
    },
    {
      title: t('paper.regretTitle'),
      strong: t('paper.regretText', { day }),
      text: null,
      gap: null,
    },
    clause(t('paper.cancelTitle'), t('paper.cancelText')),
    clause(t('paper.failedTitle'), t('paper.failedText')),
    { title: t('paper.useTitle'), strong: null, text: null, gap: 'paper.useText' },
    clause(t('paper.lawTitle'), t('paper.lawText')),
  ]
}

const contractFacts = ({ plan, price, startedOn, method }: Subscription): PaperRow[] => {
  const isYearly = plan === 'yearly'
  const amount = formatMoney(price)

  return [
    { label: t('paper.plan'), value: t(isYearly ? 'paper.planYearly' : 'paper.planMonthly') },
    {
      label: t('paper.price'),
      value: t(isYearly ? 'paper.priceYearly' : 'paper.priceMonthly', { amount }),
    },
    { label: t('paper.start'), value: formatDay(startedOn) },
    { label: t('paper.payment'), value: methodOf(method) },
  ]
}

/** The contract of the current subscription, or null for who never subscribed. */
export const buildContract = ({ account, subscription, receipts }: Session): Paper | null => {
  if (subscription === null) return null

  const { startedOn } = subscription
  // Newest first, so the last one of this subscription is its first payment.
  const first = receipts.findLast(({ paidOn }) => paidOn >= startedOn)
  const { email, name } = account

  return {
    title: t('paper.contract'),
    id: first?.id ?? null,
    company: t('paper.offeredBy'),
    person: { label: t('paper.signedBy'), lines: personOf(account) },
    refund: null,
    lines: [],
    total: null,
    facts: contractFacts(subscription),
    clauses: clausesOf(subscription),
    acceptance: t('paper.acceptanceText', {
      name: name ?? email,
      day: formatDay(startedOn),
      email,
    }),
    note: null,
  }
}
