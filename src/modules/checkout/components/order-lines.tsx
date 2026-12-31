import { formatDay, formatMoney } from '#shared/format'
import { t } from '#shared/i18n'
import { Sentence } from '#shared/ui'

import type { Quote } from '../checkout.types'

type OrderLinesProps = {
  quote: Quote
}

type LineProps = {
  label: string
  hint?: string
  amount: string
  isDiscount?: boolean
}

const Line = ({ label, hint, amount, isDiscount = false }: LineProps) => {
  return (
    <div className={`flex flex-wrap justify-between gap-x-4 ${isDiscount ? 'text-muted' : ''}`}>
      <span className="min-w-0">
        {label}

        {hint !== undefined && <span className="block text-note text-muted">{hint}</span>}
      </span>

      <span className="whitespace-nowrap text-text tabular-nums">{amount}</span>
    </div>
  )
}

const minus = (cents: number) => t('checkout.minus', { amount: formatMoney(cents) })

/** What is being bought and what comes off, one per line. */
export const OrderLines = ({ quote }: OrderLinesProps) => {
  const { plan, coupon, full, yearlyDiscount, couponDiscount } = quote
  const kind =
    plan === 'yearly' ? 'checkout.yearlySubscription' : 'checkout.monthlySubscription'

  return (
    <>
      <Line
        label={t('checkout.tenSkills')}
        hint={t(kind)}
        amount={formatMoney(full)}
      />

      {yearlyDiscount > 0 && (
        <Line
          label={t('checkout.yearlyDiscount')}
          amount={minus(yearlyDiscount)}
          isDiscount
        />
      )}

      {coupon !== null && (
        <Line
          label={t('checkout.couponLine', { code: coupon.code })}
          hint={t('checkout.couponLineHint', { percent: coupon.percent })}
          amount={minus(couponDiscount)}
          isDiscount
        />
      )}
    </>
  )
}

/** When the next charge comes, and how much it is. */
export const NextCharge = ({ quote }: OrderLinesProps) => {
  const day = formatDay(quote.nextChargeOn)

  return (
    <p className="text-note text-muted">
      <Sentence
        text={t('checkout.nextCharge', { amount: formatMoney(quote.renewal), day })}
        part={day}
      >
        <span className="whitespace-nowrap">{day}</span>
      </Sentence>
    </p>
  )
}
