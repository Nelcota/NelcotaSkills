import { type Plan, PLAN_PRICES, YEARLY_PRICE_PER_MONTH } from '#shared/backend'
import { formatMoney } from '#shared/format'
import { t } from '#shared/i18n'
import { CheckMark, Sentence } from '#shared/ui'

import { yearlySavingPercent } from '../checkout.service'
import { Choice } from './choice'

type PlanPickerProps = {
  plan: Plan
  onChoose: (plan: Plan) => void
}

const PERIODS = {
  monthly: { title: 'checkout.monthly', period: 'checkout.perMonth' },
  yearly: { title: 'checkout.yearly', period: 'checkout.perYear' },
} as const

const PlanNote = ({ plan }: { plan: Plan }) => {
  if (plan === 'monthly') return t('checkout.noMinimum')

  const amount = t('checkout.amountPerMonth', { amount: formatMoney(YEARLY_PRICE_PER_MONTH) })

  return (
    <Sentence
      text={t('checkout.equalsTo', { amount })}
      part={amount}
    />
  )
}

const PlanCard = ({ plan, isChosen }: { plan: Plan; isChosen: boolean }) => {
  const { title, period } = PERIODS[plan]

  return (
    <>
      <span className="flex min-h-7 items-center gap-3">
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
          <b className="font-semibold">{t(title)}</b>

          {plan === 'yearly' && (
            <span className="rounded-pill bg-light px-2.5 py-0.5 text-note font-medium text-ink">
              {t('checkout.yearlySaving', { percent: yearlySavingPercent() })}
            </span>
          )}
        </span>

        <CheckMark isChecked={isChosen} />
      </span>

      <span className="flex flex-wrap items-baseline gap-x-2">
        <span className="text-task">{formatMoney(PLAN_PRICES[plan])}</span>

        <span className="text-muted">{t(period)}</span>
      </span>

      <span className="text-note text-muted">
        <PlanNote plan={plan} />
      </span>
    </>
  )
}

/** Monthly or yearly, side by side. */
export const PlanPicker = ({ plan, onChoose }: PlanPickerProps) => {
  return (
    <div
      role="radiogroup"
      aria-labelledby="plano-titulo"
      className="grid gap-2.5 sm:grid-cols-2"
    >
      {(['monthly', 'yearly'] as const).map((option) => (
        <Choice
          key={option}
          name="plano"
          isChosen={plan === option}
          onChoose={() => onChoose(option)}
          className="flex flex-col gap-2.5 rounded-box well p-5 outline-offset-2"
        >
          <PlanCard
            plan={option}
            isChosen={plan === option}
          />
        </Choice>
      ))}
    </div>
  )
}
