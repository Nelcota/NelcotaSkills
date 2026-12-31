import { Link } from '@tanstack/react-router'
import { useRef, useState } from 'react'

import { type Plan, PLAN_PRICES, YEARLY_PRICE_PER_MONTH } from '#shared/backend'
import { formatMoney } from '#shared/format'
import { t } from '#shared/i18n'
import { useArrival } from '#shared/motion'

import { HomeTitle } from './home-title'
import { SpinningPrice } from './spinning-price'
import { TitleObject } from './title-object'

const OPTIONS = [
  { plan: 'monthly', label: 'home.monthly' },
  { plan: 'yearly', label: 'home.yearly' },
] as const satisfies readonly { plan: Plan; label: string }[]

type PlanSwitchProps = {
  plan: Plan
  onChoose: (plan: Plan) => void
}

const PlanSwitch = ({ plan, onChoose }: PlanSwitchProps) => {
  return (
    <fieldset
      data-plan={plan}
      className="plan-switch"
    >
      <legend className="sr-only">{t('home.planChoice')}</legend>

      {OPTIONS.map((option) => (
        <button
          key={option.plan}
          type="button"
          aria-pressed={option.plan === plan}
          onClick={() => onChoose(option.plan)}
        >
          {t(option.label)}
        </button>
      ))}
    </fieldset>
  )
}

/** What it costs, very large, and the way to buy. The plan chosen here opens the payment. */
const Offer = () => {
  const [plan, setPlan] = useState<Plan>('monthly')

  const isYearly = plan === 'yearly'

  return (
    <>
      <PlanSwitch
        plan={plan}
        onChoose={setPlan}
      />

      <div aria-live="polite">
        <SpinningPrice value={formatMoney(PLAN_PRICES[plan])} />

        <p>{t(isYearly ? 'home.perYear' : 'home.perMonth')}</p>

        <p className="mt-1 text-muted">
          {isYearly
            ? t('home.yearlyNote', { price: formatMoney(YEARLY_PRICE_PER_MONTH) })
            : t('home.monthlyNote')}
        </p>
      </div>

      <Link
        to="/criar-conta"
        search={isYearly ? { plano: 'anual' } : {}}
        className="mt-9 mb-6 button w-full max-w-80 button-buy"
      >
        {t('home.subscribe')}
      </Link>

      <p className="mb-6 max-w-96 text-balance">{t('home.included')}</p>

      <p className="text-muted">
        <b className="font-medium text-text">{t('home.refundTitle')}</b>
        <br />
        {t('home.refundText')}{' '}
        <Link
          to="/reembolso"
          className="text-text text-link"
        >
          {t('home.refundLink')}
        </Link>
      </p>
    </>
  )
}

/** The price in one block, which grows to its size as it comes in. */
export const Price = () => {
  const block = useRef<HTMLDivElement>(null)

  useArrival(block, {
    from: 0.02,
    length: 0.5,
    onProgress: (progress) => {
      const rest = (1 - progress) ** 3

      if (block.current === null) return

      block.current.style.translate = `0 ${rest * 4}rem`
      block.current.style.scale = String(1 - rest * 0.16)
    },
  })

  return (
    <section
      id="preco"
      aria-labelledby="preco-title"
      className="page"
    >
      <HomeTitle id="preco-title">
        {t('home.priceStart')} <TitleObject kind="switch" /> {t('home.priceEnd')}
      </HomeTitle>

      <div
        ref={block}
        className="home-panel mt-12 grid justify-items-center px-5 py-12 text-center md:py-20"
      >
        <Offer />
      </div>
    </section>
  )
}
