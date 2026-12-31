import { Link } from '@tanstack/react-router'

import { DaysUntil } from '#modules/billing'
import { PLAN_PRICES, type Session } from '#shared/backend'
import { formatMoney } from '#shared/format'
import { t } from '#shared/i18n'
import { ASSISTANTS, BrandLogo } from '#shared/ui'

import type { LibraryNews } from '../library.types'

type LibraryHeroProps = {
  news: LibraryNews
  session: Session
  today: string
}

/** What makes the matter plain without reading: who can be connected, the days left, the price. */
const Proof = ({ news, session, today }: LibraryHeroProps) => {
  const { subscription } = session

  if (news.kind === 'connect') {
    return (
      <div
        aria-hidden="true"
        className="flex flex-wrap gap-5 lg:gap-6"
      >
        {Object.values(ASSISTANTS).map(({ name, logo }) => (
          <BrandLogo
            key={name}
            logo={logo}
            className="size-8"
          />
        ))}
      </div>
    )
  }

  if (news.kind === 'ended') {
    return (
      <p className="text-task whitespace-nowrap tabular-nums">
        {formatMoney(PLAN_PRICES.monthly)}{' '}
        <span className="text-lead tracking-normal text-muted">{t('billing.perMonth')}</span>
      </p>
    )
  }

  const day = news.kind === 'past-due' ? subscription?.graceUntil : subscription?.usableUntil

  if (day === null || day === undefined) return null

  return (
    <DaysUntil
      day={day}
      today={today}
      isUrgent={news.kind === 'past-due'}
    />
  )
}

/** The one thing to solve, in the place of everything else the page would say at the top. */
export const LibraryHero = (props: LibraryHeroProps) => {
  const { title, text, action, to } = props.news

  return (
    <section className="tile mx-gutter mb-10 grid items-center gap-x-12 gap-y-8 p-6 lg:mx-7 lg:grid-cols-[minmax(0,1fr)_auto] lg:py-9">
      <div>
        <h2 className="text-block text-balance">{title}</h2>

        <p className="mt-3 max-w-task text-lead text-pretty text-muted">{text}</p>

        <Link
          to={to}
          className="mt-7 button px-8 button-light max-md:w-full"
        >
          {action}
        </Link>
      </div>

      <div>
        <Proof {...props} />
      </div>
    </section>
  )
}
