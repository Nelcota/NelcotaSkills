import { Link, linkOptions } from '@tanstack/react-router'

import { t } from '#shared/i18n'

import { NameSign } from './name-sign'

const COLUMNS = [
  {
    title: 'app.siteColumn',
    links: [
      { label: 'app.skills', target: linkOptions({ to: '/', hash: 'skills' }) },
      { label: 'app.prices', target: linkOptions({ to: '/', hash: 'preco' }) },
      { label: 'app.questions', target: linkOptions({ to: '/', hash: 'duvidas' }) },
    ],
  },
  {
    title: 'app.accountColumn',
    links: [
      { label: 'app.signIn', target: linkOptions({ to: '/entrar' }) },
      { label: 'app.subscribe', target: linkOptions({ to: '/criar-conta' }) },
      { label: 'app.help', target: linkOptions({ to: '/ajuda' }) },
    ],
  },
  {
    title: 'app.legalColumn',
    links: [
      { label: 'app.terms', target: linkOptions({ to: '/termos' }) },
      { label: 'app.privacy', target: linkOptions({ to: '/privacidade' }) },
      { label: 'app.refund', target: linkOptions({ to: '/reembolso' }) },
    ],
  },
] as const

type ColumnProps = {
  column: (typeof COLUMNS)[number]
}

const Column = ({ column }: ColumnProps) => {
  return (
    <div>
      <p className="mb-1.5 text-note text-muted">{t(column.title)}</p>

      <ul>
        {column.links.map(({ label, target }) => (
          <li key={label}>
            <Link
              {...target}
              className="inline-block py-1.5 hover:text-link"
            >
              {t(label)}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** The foot of every open page: where to go, who we are, and our name from side to side. */
export const SiteFooter = () => {
  return (
    <footer className="overflow-hidden print:hidden">
      <div className="page grid justify-items-center gap-11 text-center">
        <nav
          aria-label={t('app.footerNavigation')}
          className="flex justify-center gap-[clamp(1.5rem,8vw,7rem)]"
        >
          {COLUMNS.map((column) => (
            <Column
              key={column.title}
              column={column}
            />
          ))}
        </nav>

        <p className="max-w-form text-balance text-muted">
          <b className="font-medium text-text">{t('app.company')}</b> {t('app.companyText')}
        </p>
      </div>

      <NameSign />
    </footer>
  )
}
