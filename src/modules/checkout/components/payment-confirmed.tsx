import { Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'

import type { PaymentMethod, Receipt, Session } from '#shared/backend'
import { formatDay, formatMoney } from '#shared/format'
import { t } from '#shared/i18n'
import { DataList, FittingLogo, Sentence } from '#shared/ui'

import { describeCharge, periodOf } from '../checkout.service'

type PaymentConfirmedProps = {
  session: Session
}

const describeMethod = (method: PaymentMethod) => {
  if (method.kind === 'pix') return t('checkout.pix')

  return t('checkout.paidCard', { digits: method.lastDigits })
}

const buildRows = (receipt: Receipt, renewal: number) => {
  const { plan, total, discount, method, nextChargeOn } = receipt
  const coupon =
    discount === null
      ? []
      : [
          {
            label: t('checkout.couponLine', { code: discount.code }),
            value: t('checkout.minus', { amount: formatMoney(discount.amount) }),
          },
        ]
  const next =
    nextChargeOn === null
      ? []
      : [
          {
            label: t('checkout.paidNext'),
            value: describeCharge(renewal, nextChargeOn),
          },
        ]

  return [
    { label: t('checkout.plan'), value: t('checkout.paidPlan', { period: periodOf(plan) }) },
    { label: t('checkout.paidToday'), value: formatMoney(total) },
    ...coupon,
    { label: t('checkout.method'), value: describeMethod(method) },
    ...next,
  ]
}

/** The mark arrives in two halves and fits together: the purchase is whole. */
const PaidMark = () => {
  const [isFitted, setIsFitted] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setIsFitted(true), 350)

    return () => clearTimeout(timer)
  }, [])

  return (
    <FittingLogo
      fitted={[isFitted, isFitted]}
      className="my-3 size-24"
    />
  )
}

/** The subscription is on: what was paid, and the way to the last step. */
export const PaymentConfirmed = ({ session }: PaymentConfirmedProps) => {
  const { account, subscription, receipts } = session
  const receipt = receipts[0]

  if (subscription === null || receipt === undefined) return null

  return (
    <div className="mx-auto grid w-full max-w-task animate-enter justify-items-center gap-4.5 panel px-5 pt-7 pb-6 text-center lg:p-10">
      <PaidMark />

      <h1 className="text-title text-balance">{t('checkout.paidTitle')}</h1>

      <p className="text-lead text-balance text-muted">
        <Sentence
          text={t('checkout.paidText', { email: account.email })}
          part={account.email}
        />
      </p>

      <div className="my-2 w-full text-left">
        <DataList rows={buildRows(receipt, subscription.price)} />
      </div>

      <Link
        to="/conectar"
        className="button w-full button-light"
      >
        {t('checkout.connect')}
      </Link>

      <Link
        to="/assinatura/contrato"
        className="-mt-1.5 button w-full button-outline"
      >
        {t('checkout.seeContract')}
      </Link>

      {subscription.refundUntil !== null && (
        <p className="max-w-sm text-note text-balance text-muted">
          {t('checkout.refundUntil', { day: formatDay(subscription.refundUntil) })}
        </p>
      )}
    </div>
  )
}
