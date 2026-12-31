import { Link } from '@tanstack/react-router'

import { t } from '#shared/i18n'

import { DataSection } from './data-section'

/** An account that still renews cannot go: the subscription is canceled first. */
export const SubscriptionFirst = () => {
  return (
    <DataSection
      title={t('yourData.activeTitle')}
      text={t('yourData.activeText')}
    >
      <Link
        to="/assinatura"
        className="mt-6 button button-light max-lg:w-full lg:self-start"
      >
        {t('yourData.goToBilling')}
      </Link>
    </DataSection>
  )
}
