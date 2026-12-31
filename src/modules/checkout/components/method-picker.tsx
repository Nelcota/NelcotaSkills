import type { Plan } from '#shared/backend'
import { t } from '#shared/i18n'
import { CheckMark, Icon } from '#shared/ui'

import type { MethodKind } from '../checkout.types'
import type { Buyer } from '../hooks/use-buyer'
import { CardFields } from './card-fields'
import { Choice } from './choice'

type MethodPickerProps = {
  method: MethodKind
  plan: Plan
  buyer: Buyer
  onChoose: (method: MethodKind) => void
}

type MethodLineProps = {
  icon: 'card' | 'qr'
  title: string
  hint: string
  isChosen: boolean
}

const MethodLine = ({ icon, title, hint, isChosen }: MethodLineProps) => {
  return (
    <>
      <Icon
        name={icon}
        className="size-5.5 shrink-0 text-muted"
      />

      <span className="mr-auto min-w-0">
        <b className="block font-semibold">{title}</b>

        <span className="block text-note text-muted">{hint}</span>
      </span>

      <CheckMark isChecked={isChosen} />
    </>
  )
}

const LINE = 'flex items-center gap-4 rounded-box well p-5 -outline-offset-3'

/** Pix or card. The card opens its fields inside the same option. */
export const MethodPicker = ({ method, plan, buyer, onChoose }: MethodPickerProps) => {
  const isCard = method === 'card'
  const cardHint = plan === 'yearly' ? 'checkout.cardYearlyHint' : 'checkout.cardMonthlyHint'

  return (
    <div
      role="radiogroup"
      aria-labelledby="forma-titulo"
      className="grid gap-2.5"
    >
      <Choice
        name="forma"
        isChosen={!isCard}
        onChoose={() => onChoose('pix')}
        className={LINE}
      >
        <MethodLine
          icon="qr"
          title={t('checkout.pix')}
          hint={t('checkout.pixHint')}
          isChosen={!isCard}
        />
      </Choice>

      <div className={`overflow-hidden rounded-box ${isCard ? 'bg-selected' : ''}`}>
        <Choice
          name="forma"
          isChosen={isCard}
          onChoose={() => onChoose('card')}
          className={LINE}
        >
          <MethodLine
            icon="card"
            title={t('checkout.card')}
            hint={t(cardHint)}
            isChosen={isCard}
          />
        </Choice>

        {isCard && <CardFields buyer={buyer} />}
      </div>
    </div>
  )
}
