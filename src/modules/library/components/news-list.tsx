import { Link, useNavigate } from '@tanstack/react-router'

import { formatDay } from '#shared/format'
import { t } from '#shared/i18n'
import { ActingIcon, Blades, Segments } from '#shared/ui'

import { listNews } from '../library.service'
import type { LibrarySkill, NewsKind } from '../library.types'

type News = ReturnType<typeof listNews>[number]

type NewsListProps = {
  skills: readonly LibrarySkill[]
  kind?: NewsKind | 'all' | undefined
}

type ItemProps = {
  item: News
}

/** The latest change, larger than the others. */
const Latest = ({ item }: ItemProps) => {
  const { name, title, news } = item

  return (
    <section className="tile relative isolate mx-gutter mb-6 overflow-hidden px-6 py-8 lg:mx-7 lg:py-12">
      <Blades
        pulse={name}
        isWarm
        className="opacity-90"
      />

      <p className="flex items-center gap-2.5">
        <span
          aria-hidden="true"
          className="size-2 rounded-pill bg-accent"
        />

        {formatDay(news.date, 'month')}
      </p>

      <h2 className="mt-4 text-page">{title}</h2>

      <p className="mt-3 max-w-task text-lead text-pretty text-info">{news.text}</p>

      <Link
        to="/minhas-skills"
        search={{ skill: name }}
        className="mt-6 button button-small px-6 button-light"
      >
        {t('library.open')}
      </Link>
    </section>
  )
}

/** An earlier change: which skill, what changed and when. The whole block opens the skill. */
const Earlier = ({ item }: ItemProps) => {
  const { name, title, icon, news } = item

  return (
    <Link
      to="/minhas-skills"
      search={{ skill: name }}
      className="group tile flex flex-col gap-10 p-6"
    >
      <span className="flex items-center justify-between gap-4 text-note text-muted">
        <ActingIcon
          icon={icon}
          className="size-9 text-text"
        />

        {formatDay(news.date, 'month')}
      </span>

      <span>
        <span className="block text-chapter">{title}</span>
        <span className="mt-1 block text-pretty text-muted">{news.text}</span>
      </span>
    </Link>
  )
}

const EarlierNews = ({ items }: { items: readonly News[] }) => {
  if (items.length === 0) return null

  return (
    <section className="px-gutter pt-6 pb-12 lg:px-7">
      <h2 className="mb-5 text-heading">{t('library.otherNews')}</h2>

      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {items.map((item) => (
          <li
            key={item.name}
            className="grid"
          >
            <Earlier item={item} />
          </li>
        ))}
      </ul>
    </section>
  )
}

const kinds = () => {
  return [
    { value: 'all', name: t('library.everyNews') },
    { value: 'new', name: t('library.newSkills') },
    { value: 'updated', name: t('library.improvements') },
  ] as const
}

/** What changed in the skills, the latest first. */
export const NewsList = ({ skills, kind = 'all' }: NewsListProps) => {
  const navigate = useNavigate()

  const [latest, ...others] = listNews(skills).filter(
    ({ badge }) => kind === 'all' || badge === kind,
  )

  const choose = (next: NewsKind | 'all') => {
    return navigate({
      to: '/minhas-skills',
      search: { ver: 'novidades', ...(next === 'all' ? {} : { tipo: next }) },
      replace: true,
      resetScroll: false,
    })
  }

  return (
    <>
      <div className="px-gutter pb-3 lg:px-7">
        <Segments
          label={t('library.filterNews')}
          name="news-kind"
          options={kinds()}
          chosen={kind}
          onChoose={(next) => void choose(next)}
          isLabelHidden
        />
      </div>

      {latest === undefined ? (
        <p className="px-gutter pt-3 pb-12 text-muted lg:px-7">{t('library.noNews')}</p>
      ) : (
        <>
          <Latest item={latest} />

          <EarlierNews items={others} />
        </>
      )}
    </>
  )
}
