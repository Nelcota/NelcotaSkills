import { Link } from '@tanstack/react-router'

import { formatDay } from '#shared/format'
import { t } from '#shared/i18n'
import { NotchHeading } from '#shared/ui'

import type { NewsItem } from '../catalog.types'

type NewsColumnProps = {
  items: readonly NewsItem[]
}

type ItemProps = {
  item: NewsItem
}

const Item = ({ item }: ItemProps) => {
  return (
    <li className="h-full">
      <Link
        to="/skills/$name"
        params={{ name: item.name }}
        className="group flex h-full justify-between gap-x-5 gap-y-1 rounded-card border border-border bg-card px-6 py-6.5 transition-colors hover:border-border-strong max-sm:flex-col-reverse max-sm:justify-end lg:px-10 lg:py-9"
      >
        <div>
          <h3 className="text-headline text-text transition-colors group-hover:text-mint">
            {item.title}
          </h3>

          <p className="max-w-90 text-body text-text-muted">{item.text}</p>
        </div>

        <time
          dateTime={item.date}
          className="text-body whitespace-nowrap text-text-muted"
        >
          {formatDay(item.date)}
        </time>
      </Link>
    </li>
  )
}

/** The latest changes, newest first, each leading to its skill. */
export const NewsColumn = ({ items }: NewsColumnProps) => {
  if (items.length === 0) return null

  return (
    <div className="relative max-lg:mt-16">
      <NotchHeading
        id="news-title"
        title={t('catalog.newsTitle')}
        className="lg:mb-6"
      />

      <ul
        aria-labelledby="news-title"
        className="grid h-full auto-rows-fr gap-2.5 max-lg:rounded-card max-lg:bg-tray max-lg:pt-2.5 lg:gap-6"
      >
        {items.map((item) => (
          <Item
            key={item.name}
            item={item}
          />
        ))}
      </ul>
    </div>
  )
}
