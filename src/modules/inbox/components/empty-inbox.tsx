import { Link } from '@tanstack/react-router'

import { t } from '#shared/i18n'
import { Spinner } from '#shared/ui'

export const WaitingInbox = () => {
  return (
    <p className="flex items-center gap-3 text-muted">
      <Spinner />

      {t('app.loading')}
    </p>
  )
}

export const EmptyInbox = () => {
  return (
    <section className="tile p-6 lg:p-9">
      <h2 className="text-subheading">{t('inbox.empty')}</h2>

      <p className="mt-1.5 text-muted">{t('inbox.emptyHint')}</p>

      <Link
        to="/criar-conta"
        className="mt-5 button button-light"
      >
        {t('inbox.createAccount')}
      </Link>
    </section>
  )
}
