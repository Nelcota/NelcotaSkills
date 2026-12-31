import { Link, useLocation } from '@tanstack/react-router'

import { t } from '#shared/i18n'

import { useSignOut } from './use-sign-out'

const LINK =
  'flex min-h-11 items-center text-muted hover:text-text aria-[current=page]:font-semibold aria-[current=page]:text-text max-md:aria-[current=page]:hidden'

type AccountNavProps = {
  /** Outside the customer's area no page of it is open, so a phone leaves out the second. */
  isOutside?: boolean
}

/** The pages of the customer's area. A phone leaves out the one that is open. */
export const AccountNav = ({ isOutside = false }: AccountNavProps) => {
  const signOut = useSignOut()
  // On a phone the mark already leads to the skills, so on /seus-dados the link gives way.
  const isBilling = useLocation({
    select: ({ pathname }) => pathname.startsWith('/assinatura'),
  })

  return (
    <nav
      aria-label={t('app.accountNavigation')}
      className="flex gap-5 md:gap-7"
    >
      <Link
        to="/minhas-skills"
        className={`${LINK} ${isBilling || isOutside ? '' : 'max-md:hidden'}`}
      >
        {t('app.mySkills')}
      </Link>

      <Link
        to="/assinatura"
        className={`${LINK} ${isOutside ? 'max-md:hidden' : ''}`}
      >
        {t('app.subscription')}
      </Link>

      <button
        type="button"
        onClick={() => void signOut()}
        className="min-h-11 text-muted hover:text-text"
      >
        {t('app.signOut')}
      </button>
    </nav>
  )
}
