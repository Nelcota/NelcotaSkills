import { Link } from '@tanstack/react-router'

import { t } from '#shared/i18n'
import { Logo } from '#shared/ui'

type BrandLinkProps = {
  /** In the customer's area it leads to their skills instead of the shop window. */
  to?: '/' | '/minhas-skills'
}

/** The mark and the name, at the same spot of every header. */
export const BrandLink = ({ to = '/' }: BrandLinkProps) => {
  return (
    <Link
      to={to}
      aria-label={t('app.home')}
      className="flex min-h-11 items-center gap-2.5 text-lead font-semibold -outline-offset-2"
    >
      <Logo className="size-6.5" />

      {t('app.name')}
    </Link>
  )
}
