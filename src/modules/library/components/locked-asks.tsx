import { Link } from '@tanstack/react-router'

import { t } from '#shared/i18n'

import type { LockReason } from '../library.types'

const REASONS = {
  ended: { text: 'library.lockedBack', action: 'library.subscribe', to: '/assinar' },
  never: { text: 'library.lockedNew', action: 'library.subscribe', to: '/assinar' },
  payment: {
    text: 'library.lockedPayment',
    action: 'library.changePayment',
    to: '/assinatura',
  },
} as const satisfies Record<LockReason, unknown>

type LockedAsksProps = {
  lock: LockReason
}

/** In the place of the requests, how to open a skill that is closed. */
export const LockedAsks = ({ lock }: LockedAsksProps) => {
  const { text, action, to } = REASONS[lock]

  return (
    <section>
      <h3 className="mb-4 font-semibold">{t('library.asks')}</h3>

      <div className="flex flex-wrap items-center justify-between gap-3.5 rounded-box well py-3.5 pr-3.5 pl-5">
        <p className="flex-1 basis-42 text-muted">{t(text)}</p>

        <Link
          to={to}
          className="button button-small px-5.5 font-semibold button-buy"
        >
          {t(action)}
        </Link>
      </div>
    </section>
  )
}
