import { Link } from '@tanstack/react-router'

import { t } from '#shared/i18n'

import { ContactLink } from './contact-link'
import { ERROR_PAGES } from './error-page-rewrite'
import { ErrorScreen } from './error-screen'

/** Shown for any unknown address: what happened, and two ways back. */
export const NotFound = () => {
  return (
    <ErrorScreen
      id={ERROR_PAGES.notFound.id}
      code={t('errors.notFoundCode')}
      label={t('errors.code', { code: t('errors.notFoundCode') })}
      title={t('errors.notFound')}
      hint={t('errors.notFoundHint')}
    >
      <Link
        to="/"
        className="button button-light"
      >
        {t('errors.backHome')}
      </Link>

      <ContactLink />
    </ErrorScreen>
  )
}
