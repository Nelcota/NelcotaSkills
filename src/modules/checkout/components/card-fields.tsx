import { t } from '#shared/i18n'
import { TextField } from '#shared/ui'

import type { Buyer } from '../hooks/use-buyer'
import { CardPreview } from './card-preview'

type CardFieldsProps = {
  buyer: Buyer
}

/** The card, inside the option that chose it. */
export const CardFields = ({ buyer }: CardFieldsProps) => {
  const { fields, problems, change } = buyer

  return (
    <div className="grid animate-enter grid-cols-2 items-start gap-4.5 px-4.5 pt-2 pb-6">
      <div className="col-span-2 mb-2">
        <CardPreview fields={fields} />
      </div>

      <div className="col-span-2">
        <TextField
          id="cartao"
          label={t('checkout.cardNumber')}
          inputMode="numeric"
          autoComplete="cc-number"
          placeholder={t('checkout.cardNumberPlaceholder')}
          value={fields.number}
          onChange={change('number')}
          error={problems.number ?? null}
          className="tabular-nums"
        />
      </div>

      <TextField
        id="validade"
        label={t('checkout.expiry')}
        inputMode="numeric"
        autoComplete="cc-exp"
        placeholder={t('checkout.expiryPlaceholder')}
        value={fields.expiry}
        onChange={change('expiry')}
        error={problems.expiry ?? null}
        className="tabular-nums"
      />

      <TextField
        id="codigo-cartao"
        label={t('checkout.securityCode')}
        inputMode="numeric"
        autoComplete="cc-csc"
        placeholder={t('checkout.securityCodePlaceholder')}
        value={fields.securityCode}
        onChange={change('securityCode')}
        error={problems.securityCode ?? null}
        className="tabular-nums"
      />
    </div>
  )
}
