import { useRef } from 'react'

import { formatMoney } from '#shared/format'
import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

import type { CouponFailure } from '../checkout.types'
import type { CouponState } from '../hooks/use-coupon'
import { CouponField } from './coupon-field'

type CouponBoxProps = {
  id: string
  coupon: CouponState
  /** What it takes off, in cents. */
  discount: number
}

/** The server did not say whether the coupon is good: nothing for the person to fix, so no red. */
const Unanswered = ({ failure }: { failure: CouponFailure | null }) => {
  if (failure !== 'offline' && failure !== 'unavailable') return null

  const isOffline = failure === 'offline'

  return (
    <output className="flex gap-2 text-note">
      <Icon
        name="warning"
        className="mt-0.5 size-4.5 shrink-0 text-info"
      />

      <span>
        <b className="font-medium text-info">
          {t(isOffline ? 'ui.offlineTitle' : 'checkout.couponUnavailable')}
        </b>{' '}
        {t(isOffline ? 'ui.offlineHint' : 'checkout.couponUnavailableFix')}
      </span>
    </output>
  )
}

const AppliedCoupon = ({ coupon, discount }: Omit<CouponBoxProps, 'id'>) => {
  return (
    <div className="flex items-center gap-3 rounded-box bg-selected py-1.5 pr-4 pl-4.5">
      <Icon
        name="done"
        className="size-5.5 shrink-0"
      />

      <output className="min-w-0">
        <b className="block font-semibold wrap-anywhere">
          {t('checkout.couponApplied', { code: coupon.code.trim() })}
        </b>

        <span className="sr-only">
          {t('checkout.couponDiscountToday', { amount: formatMoney(discount) })}
        </span>
      </output>

      <button
        type="button"
        onClick={coupon.remove}
        className="-mr-2 ml-auto min-h-11 rounded-row px-2 text-link"
      >
        {t('checkout.couponRemove')}
      </button>
    </div>
  )
}

/** The coupon: typed and applied, or already taking its part off the total. */
export const CouponBox = ({ id, coupon, discount }: CouponBoxProps) => {
  const box = useRef<HTMLDivElement>(null)

  /** What was pressed may be gone after the answer: the focus goes to what took its place. */
  const apply = async () => {
    const isApplied = await coupon.apply()

    requestAnimationFrame(() => {
      box.current?.querySelector<HTMLElement>(isApplied ? 'button' : 'input')?.focus()
    })
  }

  if (coupon.applied !== null) {
    return (
      <div ref={box}>
        <AppliedCoupon
          coupon={coupon}
          discount={discount}
        />
      </div>
    )
  }

  return (
    <div
      ref={box}
      className="grid gap-2"
    >
      <CouponField
        id={id}
        coupon={coupon}
        onApply={() => void apply()}
      />

      <Unanswered failure={coupon.failure} />
    </div>
  )
}
