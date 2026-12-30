import {
  addDays,
  type PaymentMethod,
  type Plan,
  PLAN_PRICES,
  type Receipt,
  type Subscription,
} from '#contract'
import { formatDay, formatMoney } from '#shared/format'
import { t } from '#shared/i18n'

import type { Mail } from './mail-types.ts'

const REFUND_DAYS = 7

const planName = (plan: Plan) => t(plan === 'yearly' ? 'inbox.yearly' : 'inbox.monthly')

const methodName = (method: PaymentMethod) => {
  if (method.kind === 'pix') return t('inbox.pix')

  return t('inbox.card', { digits: method.lastDigits })
}

const toReceipt = ({ id }: Receipt) => ({
  label: t('inbox.seeReceipt'),
  path: `/assinatura/recibo?numero=${id}`,
})

const TO_SUBSCRIPTION = { path: '/assinatura' } as const

export const writeReceiptMail = (receipt: Receipt): Mail => {
  const { id, total, plan, paidOn, method, periodEndsOn } = receipt

  return {
    subject: t('inbox.paidSubject', { amount: formatMoney(total) }),
    title: t('inbox.paidTitle'),
    blocks: [
      { type: 'amount', text: formatMoney(total) },
      {
        type: 'facts',
        rows: [
          { label: t('inbox.plan'), value: planName(plan) },
          { label: t('inbox.paidOn'), value: formatDay(paidOn) },
          { label: t('inbox.method'), value: methodName(method) },
          { label: t('inbox.nextCharge'), value: formatDay(addDays(periodEndsOn, 1)) },
          { label: t('inbox.receipt'), value: id },
        ],
      },
      {
        type: 'actions',
        main: toReceipt(receipt),
        other: { label: t('inbox.seeContract'), path: '/assinatura/contrato' },
      },
      {
        type: 'note',
        text: t('inbox.paidNote', { day: formatDay(addDays(paidOn, REFUND_DAYS)) }),
      },
    ],
  }
}

export const writeRefundMail = (receipt: Receipt): Mail => {
  const { id, total, method, refundedOn, paidOn } = receipt
  const place = method.kind === 'pix' ? t('inbox.refundPix') : t('inbox.refundCard')

  return {
    subject: t('inbox.refundSubject', { amount: formatMoney(total) }),
    title: t('inbox.refundTitle'),
    blocks: [
      { type: 'amount', text: formatMoney(total) },
      {
        type: 'facts',
        rows: [
          { label: t('inbox.refundedOn'), value: formatDay(refundedOn ?? paidOn) },
          { label: t('inbox.refundWhere'), value: place },
          { label: t('inbox.receipt'), value: id },
        ],
      },
      { type: 'actions', main: toReceipt(receipt) },
      { type: 'note', text: t('inbox.refundNote') },
    ],
  }
}

export const writeRenewalMail = (subscription: Subscription): Mail => {
  const { nextChargeOn, usableUntil, method } = subscription
  const plan = subscription.nextPlan ?? subscription.plan
  const title = t('inbox.renewalTitle', { day: formatDay(nextChargeOn, 'month') })

  return {
    subject: title,
    title,
    blocks: [
      {
        type: 'day',
        day: nextChargeOn,
        title: formatMoney(PLAN_PRICES[plan]),
        text: methodName(method),
      },
      {
        type: 'facts',
        rows: [
          { label: t('inbox.plan'), value: planName(plan) },
          { label: t('inbox.chargeOn'), value: formatDay(nextChargeOn) },
          { label: t('inbox.method'), value: methodName(method) },
        ],
      },
      { type: 'actions', main: { label: t('inbox.seeSubscription'), ...TO_SUBSCRIPTION } },
      {
        type: 'note',
        text: t('inbox.renewalNote', { day: formatDay(usableUntil, 'month') }),
      },
    ],
  }
}

type Failed = { graceUntil: string; price: number; method: PaymentMethod }

export const writeFailedMail = ({ graceUntil, price, method }: Failed): Mail => ({
  subject: t('inbox.failedTitle'),
  title: t('inbox.failedTitle'),
  blocks: [
    {
      type: 'day',
      day: graceUntil,
      title: t('inbox.activeUntil'),
      text: formatDay(graceUntil),
    },
    { type: 'text', text: t('inbox.failedText') },
    {
      type: 'facts',
      rows: [
        { label: t('inbox.amount'), value: formatMoney(price) },
        { label: t('inbox.method'), value: methodName(method) },
      ],
    },
    { type: 'actions', main: { label: t('inbox.failedAction'), ...TO_SUBSCRIPTION } },
  ],
})

export const writeCanceledMail = ({ usableUntil, plan }: Subscription): Mail => ({
  subject: t('inbox.canceledSubject'),
  title: t('inbox.canceledTitle'),
  blocks: [
    {
      type: 'day',
      day: usableUntil,
      title: t('inbox.usableUntil'),
      text: formatDay(usableUntil),
    },
    {
      type: 'facts',
      rows: [
        { label: t('inbox.plan'), value: planName(plan) },
        { label: t('inbox.nextCharge'), value: t('inbox.none') },
      ],
    },
    { type: 'actions', main: { label: t('inbox.seeSubscription'), ...TO_SUBSCRIPTION } },
    { type: 'note', text: t('inbox.canceledNote') },
  ],
})

export const writeEndedMail = (): Mail => ({
  subject: t('inbox.endedTitle'),
  title: t('inbox.endedTitle'),
  blocks: [
    { type: 'text', text: t('inbox.endedText') },
    { type: 'actions', main: { label: t('inbox.endedAction'), path: '/assinar' } },
  ],
})
