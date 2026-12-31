import { t } from '#shared/i18n'
import { BusyButton, FieldError } from '#shared/ui'

import { describeCoupon } from '../checkout.service'
import type { CouponState } from '../hooks/use-coupon'

type CouponFieldProps = {
  id: string
  coupon: CouponState
  onApply: () => void
}

/** The code and the button that applies it, on one line, with the problem under both. */
export const CouponField = ({ id, coupon, onApply }: CouponFieldProps) => {
  const problem = describeCoupon(coupon.failure)
  const problemId = `${id}-note`
  const edge = problem === null ? 'border-field-edge focus-visible:border-text' : 'border-error'

  return (
    <div>
      <label
        htmlFor={id}
        className="mb-2 block font-semibold"
      >
        {t('checkout.coupon')}
      </label>

      <div className="flex gap-2.5">
        <input
          id={id}
          name={id}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder={t('checkout.couponPlaceholder')}
          value={coupon.code}
          aria-invalid={problem !== null}
          aria-describedby={problem === null ? undefined : problemId}
          onChange={(event) => coupon.change(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return

            // It sits inside the payment form: Enter here applies the coupon and does not pay.
            event.preventDefault()
            onApply()
          }}
          className={`min-h-13 w-full min-w-0 rounded-box border well px-4 text-body outline-hidden placeholder:text-muted focus-visible:ring-1 focus-visible:ring-current ${edge}`}
        />

        <BusyButton
          type="button"
          isBusy={coupon.isBusy}
          busyLabel={t('checkout.couponApplying')}
          onClick={onApply}
          className="button shrink-0 px-4 button-soft"
        >
          {t('checkout.couponApply')}
        </BusyButton>
      </div>

      {problem !== null && (
        <FieldError
          id={problemId}
          {...problem}
        />
      )}
    </div>
  )
}
