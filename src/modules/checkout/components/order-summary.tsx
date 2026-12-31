import { formatMoney } from '#shared/format'
import { t } from '#shared/i18n'
import { Icon, RollingText } from '#shared/ui'

import type { Quote } from '../checkout.types'
import type { CouponState } from '../hooks/use-coupon'
import { ContractSummary } from './contract-summary'
import { CouponBox } from './coupon-box'
import { NextCharge, OrderLines } from './order-lines'

type OrderSummaryProps = {
  quote: Quote
  coupon: CouponState
  /** The coupon can change until the order is sent. */
  isOpen: boolean
}

/** The purchase beside the form, always up to date. A phone has TotalDisclosure instead. */
export const OrderSummary = ({ quote, coupon, isOpen }: OrderSummaryProps) => {
  return (
    <aside
      aria-label={t('checkout.summary')}
      className="sticky top-6 hidden gap-5 self-start panel p-8 lg:grid"
    >
      <div className="mb-4 text-center">
        <p className="text-muted">{t('checkout.totalToday')}</p>

        <p className="mt-2 text-amount">
          <RollingText text={formatMoney(quote.total)} />
        </p>

        <div className="mt-3">
          <NextCharge quote={quote} />
        </div>
      </div>

      <OrderLines quote={quote} />

      {isOpen && (
        <CouponBox
          id="cupom"
          coupon={coupon}
          discount={quote.couponDiscount}
        />
      )}

      <ContractSummary quote={quote} />
    </aside>
  )
}

/** On a phone, the total stays at the top and opens to show how it was reached. */
export const TotalDisclosure = ({ quote }: { quote: Quote }) => {
  return (
    <details className="group mb-7 panel lg:hidden">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2.5 px-5 py-4.5 [&::-webkit-details-marker]:hidden">
        {t('checkout.totalToday')}

        <b className="ml-auto text-task">
          <RollingText text={formatMoney(quote.total)} />
        </b>

        <Icon
          name="down"
          className="size-5 group-open:rotate-180"
        />
      </summary>

      <div className="grid gap-3.5 px-5 pt-1 pb-5">
        <OrderLines quote={quote} />

        <NextCharge quote={quote} />
      </div>
    </details>
  )
}
