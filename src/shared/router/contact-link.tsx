import { Link } from '@tanstack/react-router'

import { t } from '#shared/i18n'

/** The second way out of every error page. */
export const ContactLink = () => {
  return (
    <Link
      to="/ajuda"
      className="button button-outline"
    >
      {t('app.contact')}
    </Link>
  )
}
