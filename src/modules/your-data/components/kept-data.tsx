import { Link } from '@tanstack/react-router'

import type { Session } from '#shared/backend'
import { t } from '#shared/i18n'
import { Icon, ToDefine } from '#shared/ui'

import { listKept } from '../your-data.service'
import type { KeptItem } from '../your-data.types'

const ICONS = {
  email: 'mail',
  name: 'user',
  photo: 'camera',
  document: 'document',
  card: 'card',
  devices: 'computer',
  access: 'key',
} as const satisfies Record<KeptItem['id'], string>

type KeptRowProps = {
  item: KeptItem
}

const KeptRow = ({ item }: KeptRowProps) => {
  const { id, label, value, why, until, action, to } = item

  return (
    <li className="table-line items-center py-3">
      <div className="flex items-center gap-3.5">
        <Icon
          name={ICONS[id]}
          className="size-5 shrink-0 text-muted"
        />

        <p className="min-w-0">
          <span className="block wrap-anywhere">{value}</span>
          <span className="block text-note text-muted">{label}</span>
        </p>
      </div>

      <p className="max-lg:pl-14.5! max-lg:text-note">{t(why)}</p>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-muted max-lg:pl-14.5! max-lg:text-note">
        <p className="min-w-0 flex-1 basis-32">
          {until === null ? <ToDefine what="yourData.receiptsKeptTerm" /> : t(until)}
        </p>

        <Link
          to={to}
          className="button button-small min-w-24 shrink-0 button-outline text-text"
        >
          {t(action)}
          <span className="sr-only">{label}</span>
        </Link>
      </div>
    </li>
  )
}

type KeptDataProps = {
  session: Session
}

/** What the company knows about the person, why, until when, and how to change each thing. */
export const KeptData = ({ session }: KeptDataProps) => {
  return (
    <section className="tile py-6">
      <h2 className="px-6 text-subheading">{t('yourData.keptTitle')}</h2>

      <p className="mt-1 px-6 text-muted">{t('legal.keepSummary')}</p>

      <div
        aria-hidden="true"
        className="table-line pt-6 pb-2 text-note text-muted max-lg:hidden"
      >
        <span>{t('legal.keepData')}</span>
        <span>{t('legal.keepWhy')}</span>
        <span>{t('legal.keepTime')}</span>
      </div>

      <ul className="max-lg:mt-4">
        {listKept(session).map((item) => (
          <KeptRow
            key={item.id}
            item={item}
          />
        ))}
      </ul>

      <p className="mt-4 flex gap-3.5 px-6 text-note text-pretty text-muted">
        <span className="flex h-lh items-center">
          <Icon
            name="lock"
            className="size-5"
          />
        </span>

        {t('legal.keepPassword')}
      </p>
    </section>
  )
}
