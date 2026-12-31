import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import { DaysLeft, useToday } from '#modules/billing'
import type { Session } from '#shared/backend'
import { formatDay } from '#shared/format'
import { t } from '#shared/i18n'
import { ActingIcon, Icon } from '#shared/ui'

import { listNews } from '../library.service'
import type { LibrarySkill } from '../library.types'

/** How many favorites fit as icons before the rest becomes a number. */
const MAX_ICONS = 5

/** Nothing to charge. */
const NO_DAY = '–'

type LibrarySummaryProps = {
  session: Session
  skills: readonly LibrarySkill[]
}

type TileProps = {
  title: string
  icon: 'bell' | 'calendar' | 'star'
  children: ReactNode
}

const TILE = 'group tile flex min-h-44 flex-col justify-between gap-6 p-5 lg:min-h-48 lg:p-6'

const TileBody = ({ title, icon, children }: TileProps) => {
  return (
    <>
      <span className="flex items-center justify-between text-muted">
        {title}

        <Icon
          name={icon}
          className="size-5"
        />
      </span>

      {children}
    </>
  )
}

const FavoriteIcons = ({ session, skills }: LibrarySummaryProps) => {
  const names = new Set(session.favoriteSkills)
  const favorites = skills.filter(({ name }) => names.has(name))

  const more = `+${String(favorites.length - MAX_ICONS)}`

  if (favorites.length === 0) {
    return <span className="text-block">{favorites.length}</span>
  }

  return (
    <span className="flex items-center gap-3 lg:gap-4">
      <span className="sr-only">{favorites.length}</span>

      {favorites.slice(0, MAX_ICONS).map(({ name, icon }) => (
        <ActingIcon
          key={name}
          icon={icon}
          className="size-7 text-accent lg:size-9"
        />
      ))}

      {favorites.length > MAX_ICONS && <span className="text-lead">{more}</span>}
    </span>
  )
}

const LatestNews = ({ skills }: Pick<LibrarySummaryProps, 'skills'>) => {
  const news = listNews(skills)
  const [latest] = news

  if (latest === undefined) return <span className="text-block">{news.length}</span>

  return (
    <span>
      <span className="block text-subheading lg:text-task">{latest.title}</span>

      <span className="mt-1 flex items-center gap-2 text-note text-muted">
        <span
          aria-hidden="true"
          className="size-2 rounded-pill bg-accent"
        />

        {formatDay(latest.news.date, 'month')}
      </span>
    </span>
  )
}

const NextCharge = ({ session }: Pick<LibrarySummaryProps, 'session'>) => {
  const { subscription } = session

  const today = useToday()

  // Late or canceled, there is no day to announce: the notice above says what to do.
  if (subscription?.status !== 'active') return <span className="text-block">{NO_DAY}</span>

  const day = formatDay(subscription.nextChargeOn, 'month')

  return (
    <span className="grid gap-3">
      <span className="text-block">{day}</span>

      <DaysLeft
        subscription={subscription}
        today={today}
      />
    </span>
  )
}

/** What the person has at a glance. Each block leads to where it is looked after. */
export const LibrarySummary = ({ session, skills }: LibrarySummaryProps) => {
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(9.5rem,100%),1fr))] gap-3 px-gutter pb-10 lg:grid-cols-3 lg:px-7">
      <Link
        to="/minhas-skills"
        search={{ ver: 'favoritas' }}
        className={TILE}
      >
        <TileBody
          title={t('library.favorites')}
          icon="star"
        >
          <FavoriteIcons
            session={session}
            skills={skills}
          />
        </TileBody>
      </Link>

      <Link
        to="/minhas-skills"
        search={{ ver: 'novidades' }}
        className={`${TILE} tile-warm`}
      >
        <TileBody
          title={t('library.whatsNew')}
          icon="bell"
        >
          <LatestNews skills={skills} />
        </TileBody>
      </Link>

      <Link
        to="/assinatura"
        className={`${TILE} max-lg:col-span-full`}
      >
        <TileBody
          title={t('library.nextCharge')}
          icon="calendar"
        >
          <NextCharge session={session} />
        </TileBody>
      </Link>
    </div>
  )
}
