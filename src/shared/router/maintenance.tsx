import { t } from '#shared/i18n'

import { ContactLink } from './contact-link'
import { ERROR_PAGES } from './error-page-rewrite'
import { ErrorScreen } from './error-screen'

/** Shown while the site is being updated. The skills already installed do not depend on it. */
export const Maintenance = () => {
  return (
    <ErrorScreen
      id={ERROR_PAGES.maintenance.id}
      code={t('errors.maintenanceCode')}
      label={t('errors.code', { code: t('errors.maintenanceCode') })}
      title={t('errors.maintenance')}
      hint={t('errors.maintenanceHint')}
      isWaiting
    >
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="button button-light"
      >
        {t('ui.retry')}
      </button>

      <ContactLink />
    </ErrorScreen>
  )
}
