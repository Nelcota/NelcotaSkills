import { Link } from '@tanstack/react-router'

import { t } from '#shared/i18n'

/** The two documents, at the foot of the sign-in pages. */
export const LegalLinks = () => {
  return (
    <nav
      aria-label={t('account.legalNavigation')}
      className="flex justify-center gap-5"
    >
      <Link
        to="/termos"
        className="flex min-h-11 items-center text-text text-link"
      >
        {t('account.terms')}
      </Link>

      <Link
        to="/privacidade"
        className="flex min-h-11 items-center text-text text-link"
      >
        {t('account.privacy')}
      </Link>
    </nav>
  )
}
