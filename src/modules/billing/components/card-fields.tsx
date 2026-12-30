import type { CardData } from '#shared/backend'
import { maskCardNumber, maskExpiry, maskSecurityCode } from '#shared/form'
import { t } from '#shared/i18n'
import { TextField } from '#shared/ui'

import type { CardProblems } from '../card.service'

type CardFieldsProps = {
  card: CardData
  problems: CardProblems
  onChange: (field: keyof CardData, value: string) => void
}

export const CardFields = ({ card, problems, onChange }: CardFieldsProps) => {
  return (
    <div className="grid grid-cols-2 items-start gap-4">
      <div className="col-span-2">
        <TextField
          id="card-number"
          label={t('billing.cardNumber')}
          inputMode="numeric"
          autoComplete="cc-number"
          placeholder={t('billing.cardNumberExample')}
          value={card.number}
          error={problems.number}
          onChange={(value) => onChange('number', maskCardNumber(value))}
        />
      </div>

      <TextField
        id="card-expiry"
        label={t('billing.cardExpiry')}
        inputMode="numeric"
        autoComplete="cc-exp"
        placeholder={t('billing.cardExpiryExample')}
        value={card.expiry}
        error={problems.expiry}
        onChange={(value) => onChange('expiry', maskExpiry(value))}
      />

      <TextField
        id="card-code"
        label={t('billing.cardCode')}
        inputMode="numeric"
        autoComplete="cc-csc"
        placeholder={t('billing.cardCodeExample')}
        value={card.securityCode}
        error={problems.securityCode}
        onChange={(value) => onChange('securityCode', maskSecurityCode(value))}
      />
    </div>
  )
}
