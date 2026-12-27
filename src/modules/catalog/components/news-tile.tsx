import { Link } from '@tanstack/react-router'

import { formatDay } from '#shared/format'
import { t } from '#shared/i18n'

import type { NewsItem } from '../catalog.types'

type NewsTileProps = {
  items: readonly NewsItem[]
}

type ItemProps = {
  item: NewsItem
}

const Item = ({ item }: ItemProps) => {
  return (
    <li className="border-t border-line">
      <Link
        to="/skills/$name"
        params={{ name: item.name }}
        className="group flex h-full items-center justify-between gap-x-5 gap-y-1 py-2 max-md:py-4 max-sm:flex-col-reverse max-sm:items-start"
      >
        <div>
          <h3 className="text-headline text-text transition-colors group-hover:text-mint">
            {item.title}
          </h3>

          {/* Beside three other tiles there is room for the title alone. */}
          <p className="text-label text-text-muted md:hidden">{item.text}</p>
        </div>

        <time
          dateTime={item.date}
          className="text-label whitespace-nowrap text-text-muted"
        >
          {formatDay(item.date)}
        </time>
      </Link>
    </li>
  )
}

/** The latest changes, newest first, each leading to its skill. */
export const NewsTile = ({ items }: NewsTileProps) => {
  if (items.length === 0) return null

  return (
    <section
      aria-labelledby="news-title"
      className="flex flex-col rounded-card border border-border bg-card px-6 pt-6.5 pb-2 md:col-span-2 md:px-9 md:pt-7.5 md:pb-2.5"
    >
      <h2
        id="news-title"
        className="pb-3.5 text-subtitle text-text"
      >
        {t('catalog.newsTitle')}
      </h2>

      <ul className="grid grow md:auto-rows-fr">
        {items.map((item) => (
          <Item
            key={item.name}
            item={item}
          />
        ))}
      </ul>
    </section>
  )
}
