import { formatMoney } from '#shared/format'
import { t } from '#shared/i18n'
import { CheckMark, FieldError, Sentence } from '#shared/ui'

import { describeCharge, everyOf } from '../checkout.service'
import type { Quote } from '../checkout.types'
import type { Checkout } from '../hooks/use-checkout'

type AuthorizationProps = {
  quote: Quote
  authorization: Checkout['authorization']
}

/** The yes to the charge of now and to the renewals, with the amounts and the day in it. */
export const Authorization = ({ quote, authorization }: AuthorizationProps) => {
  const { isGiven, isMissing, change } = authorization
  const charge = describeCharge(quote.renewal, quote.nextChargeOn)

  return (
    <div>
      <label className="relative flex cursor-pointer gap-4 rounded-row py-1 has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-info">
        <input
          type="checkbox"
          name="autorizo"
          checked={isGiven}
          aria-invalid={isMissing}
          aria-describedby={isMissing ? 'autorizo-note' : undefined}
          onChange={(event) => change(event.target.checked)}
          className="sr-only"
        />

        <CheckMark isChecked={isGiven} />

        <span className="text-pretty">
          {t('checkout.authorize', {
            amount: formatMoney(quote.total),
            every: everyOf(quote.plan),
          })}

          <span className="mt-1.5 block text-muted">
            <Sentence
              text={t('checkout.authorizeNext', { charge })}
              part={charge}
            />
          </span>
        </span>
      </label>

      {isMissing && (
        <FieldError
          id="autorizo-note"
          problem={t('checkout.authorizeMissing')}
          fix={t('checkout.authorizeMissingFix')}
        />
      )}
    </div>
  )
}
