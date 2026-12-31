import { Link } from '@tanstack/react-router'

import { t } from '#shared/i18n'
import { usePlanSearch } from '#shared/router'

import { StepHeading } from './step-heading'

/** The account exists and the person is in: only the subscription is missing. */
export const AccountCreated = () => {
  const planSearch = usePlanSearch()

  return (
    <div className="grid animate-enter gap-4.5">
      <StepHeading title={t('account.createdHeading')}>{t('account.createdText')}</StepHeading>

      <Link
        to="/assinar"
        search={planSearch}
        className="button w-full button-buy"
      >
        {t('account.subscribeNow')}
      </Link>

      <Link
        to="/"
        className="button w-full button-outline"
      >
        {t('account.notNow')}
      </Link>
    </div>
  )
}
