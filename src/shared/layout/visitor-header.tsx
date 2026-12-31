import { Link } from '@tanstack/react-router'

import { useSession } from '#shared/backend'
import { t } from '#shared/i18n'

import { AccountNav } from './account-nav'
import { PlainHeader } from './plain-header'

/** The header of a page both customers and visitors open: the customer's links, or the way in. */
export const VisitorHeader = () => {
  const session = useSession()

  if (session !== null) {
    return (
      <PlainHeader to="/minhas-skills">
        <AccountNav isOutside />
      </PlainHeader>
    )
  }

  return (
    <PlainHeader>
      <Link
        to="/entrar"
        className="flex min-h-11 items-center text-muted hover:text-text"
      >
        {t('app.signIn')}
      </Link>
    </PlainHeader>
  )
}
