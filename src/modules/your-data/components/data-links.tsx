import { Link } from '@tanstack/react-router'

import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

const LINKS = [
  {
    to: '/privacidade',
    hash: 'com-quem-dividimos',
    title: 'legal.shareTitle',
    text: 'legal.shareSummary',
  },
  {
    to: '/privacidade',
    hash: 'seus-direitos',
    title: 'legal.rightsTitle',
    text: 'legal.rightsSummary',
  },
  {
    to: '/ajuda',
    hash: undefined,
    title: 'yourData.askTitle',
    text: 'yourData.askText',
  },
] as const

/** What else a person asks about their data. Each one leads to the whole answer. */
export const DataLinks = () => {
  return (
    <ul className="grid gap-x-3 gap-y-5 py-7 *:px-6 md:grid-cols-3">
      {LINKS.map(({ to, hash, title, text }) => (
        <li
          key={title}
          className="grid"
        >
          <Link
            to={to}
            {...(hash === undefined ? {} : { hash })}
            className="group block md:pr-6"
          >
            <span>
              <span className="flex items-center gap-2 text-lead group-hover:underline">
                {t(title)}

                <Icon
                  name="chevron"
                  className="size-4.5 text-muted"
                />
              </span>

              <span className="mt-1 block text-pretty text-muted">{t(text)}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
