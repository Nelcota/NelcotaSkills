import { Link } from '@tanstack/react-router'

import { t } from '#shared/i18n'

import { ContactLink } from './contact-link'
import { ERROR_PAGES } from './error-page-rewrite'
import { ErrorScreen } from './error-screen'

/** Shown when the account was closed in this browser from somewhere else, or after a long time. */
export const SessionEnded = () => {
  return (
    <ErrorScreen
      id={ERROR_PAGES.sessionEnded.id}
      code={t('errors.sessionCode')}
      label={t('errors.code', { code: t('errors.sessionCode') })}
      title={t('errors.session')}
      hint={t('errors.sessionHint')}
    >
      <Link
        to="/entrar"
        className="button button-light"
      >
        {t('errors.signInAgain')}
      </Link>

      <ContactLink />
    </ErrorScreen>
  )
}
