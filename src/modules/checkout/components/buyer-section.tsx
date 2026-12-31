import { t } from '#shared/i18n'
import { TextField } from '#shared/ui'

import type { Buyer } from '../hooks/use-buyer'

type BuyerSectionProps = {
  email: string
  buyer: Buyer
}

/** Whose account it is and who pays. */
export const BuyerSection = ({ email, buyer }: BuyerSectionProps) => {
  const { fields, problems, change } = buyer

  return (
    <>
      <p className="wrap-anywhere">
        <span className="block text-note text-muted">{t('checkout.account')}</span>

        {email}
      </p>

      <div className="grid items-start gap-4.5 sm:grid-cols-2">
        <TextField
          id="nome"
          label={t('checkout.name')}
          autoComplete="name"
          placeholder={t('checkout.namePlaceholder')}
          value={fields.name}
          onChange={change('name')}
          error={problems.name ?? null}
        />

        <TextField
          id="documento"
          label={t('checkout.document')}
          inputMode="numeric"
          autoComplete="off"
          autoCapitalize="characters"
          placeholder={t('checkout.documentPlaceholder')}
          value={fields.document}
          onChange={change('document')}
          error={problems.document ?? null}
          className="tabular-nums"
        />
      </div>
    </>
  )
}
