import { Link } from '@tanstack/react-router'

import { PLAN_PRICES, YEARLY_SAVINGS } from '#shared/backend'
import { formatMoney } from '#shared/format'
import { t } from '#shared/i18n'

/** For who has an account and never subscribed. */
export const NoPlan = () => {
  return (
    <section className="flex flex-1 flex-col items-start px-5 py-5.5 lg:px-7 lg:py-6.5">
      <h2 className="text-subheading">{t('billing.noneTitle')}</h2>

      <p className="mt-2 max-w-task text-muted">{t('billing.noneText')}</p>

      <p className="mt-6.5 text-lead text-muted">
        <strong className="mr-1 text-amount text-text tabular-nums">
          {formatMoney(PLAN_PRICES.monthly)}
        </strong>{' '}
        {t('billing.perMonth')}
      </p>

      <p className="mt-1 text-note text-muted">
        {t('billing.noneYearly', {
          price: formatMoney(PLAN_PRICES.yearly),
          amount: formatMoney(YEARLY_SAVINGS),
        })}
      </p>

      <div className="mt-6.5 flex flex-wrap gap-3 max-lg:w-full max-lg:flex-col">
        <Link
          to="/assinar"
          className="button button-buy"
        >
          {t('billing.subscribe')}
        </Link>

        <Link
          to="/minhas-skills"
          className="button button-outline"
        >
          {t('billing.seeSkills')}
        </Link>
      </div>
    </section>
  )
}
