import { formatMoney } from '#shared/format'
import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

import { everyOf, periodOf } from '../checkout.service'
import type { Quote } from '../checkout.types'

type ContractSummaryProps = {
  quote: Quote
}

const describePrice = ({ plan, renewal, couponDiscount }: Quote) => {
  const amount = formatMoney(renewal)
  const period = periodOf(plan)

  if (couponDiscount === 0) return t('checkout.contractPriceText', { amount, period })

  const discount = formatMoney(couponDiscount)

  return t('checkout.contractPriceCouponText', { amount, period, discount })
}

/** The contract in five lines, open before anything is paid. */
export const ContractSummary = ({ quote }: ContractSummaryProps) => {
  const clauses = [
    { title: t('checkout.contractWhat'), text: t('checkout.contractWhatText') },
    { title: t('checkout.contractPrice'), text: describePrice(quote) },
    {
      title: t('checkout.contractRenewal'),
      text: t('checkout.contractRenewalText', { every: everyOf(quote.plan) }),
    },
    { title: t('checkout.contractCancel'), text: t('checkout.contractCancelText') },
    { title: t('checkout.contractRefund'), text: t('checkout.contractRefundText') },
  ]

  return (
    <details
      open
      className="group"
    >
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
        {t('checkout.contract')}

        <Icon
          name="down"
          className="size-5 group-open:rotate-180"
        />
      </summary>

      <ul className="mt-1 grid gap-2 text-note text-muted">
        {clauses.map(({ title, text }) => (
          <li key={title}>
            <b className="font-semibold text-text">{title}</b> {text}
          </li>
        ))}
      </ul>
    </details>
  )
}
