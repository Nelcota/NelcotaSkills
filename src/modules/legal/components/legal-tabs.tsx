import { Link, linkOptions } from '@tanstack/react-router'

import { t } from '#shared/i18n'

const TABS = [
  { label: 'legal.terms', target: linkOptions({ to: '/termos' }) },
  { label: 'legal.privacy', target: linkOptions({ to: '/privacidade' }) },
  { label: 'legal.refund', target: linkOptions({ to: '/reembolso' }) },
] as const

/** The way between the three legal pages. */
export const LegalTabs = () => {
  return (
    <nav
      aria-label={t('legal.pages')}
      className="mx-auto flex min-h-13 max-w-full flex-wrap items-stretch gap-1 rounded-pill bg-lift p-1.5 max-md:bg-raised md:w-max print:hidden"
    >
      {TABS.map(({ label, target }) => (
        <Link
          key={label}
          {...target}
          className="flex min-h-10 items-center justify-center rounded-pill px-2.5 text-muted hover:text-text aria-[current=page]:bg-accent-tint aria-[current=page]:text-text max-md:flex-auto max-md:text-note md:px-4.5"
        >
          {t(label)}
        </Link>
      ))}
    </nav>
  )
}
