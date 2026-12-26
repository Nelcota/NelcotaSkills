import { Link } from '@tanstack/react-router'

import { formatDay } from '#shared/format'
import { t } from '#shared/i18n'
import { sectionLink } from '#shared/router'
import { Icon } from '#shared/ui'

import type { AuditScene, NewsItem } from '../catalog.types'
import { HeroAudits } from './hero-audits'

type CatalogHeroProps = {
  scenes: readonly AuditScene[]
  /** The latest change, on the tag that hangs from the bar. */
  latest: NewsItem | null
}

type NewsFlagProps = {
  item: NewsItem | null
}

const NewsFlag = ({ item }: NewsFlagProps) => {
  if (item === null) return null

  return (
    <Link
      to="/skills/$name"
      params={{ name: item.name }}
      className="flag text-label font-medium transition-colors"
    >
      <time
        dateTime={item.date}
        className="max-sm:hidden"
      >
        {formatDay(item.date)}
      </time>

      <span
        aria-hidden="true"
        className="size-1 rounded-pill bg-current max-sm:hidden"
      />

      <span className="truncate">{item.title}</span>

      <Icon
        name="arrow"
        className="size-4 shrink-0"
      />
    </Link>
  )
}

const HeroText = () => {
  return (
    <div className="lg:max-xl:w-[46%] xl:w-117.5 xl:pt-51.5">
      <h1
        id="hero-title"
        className="animate-rise text-title text-balance text-text"
      >
        {t('catalog.title')}
      </h1>

      <p className="mt-6 animate-rise text-subtitle text-pretty text-text-muted [animation-delay:30ms]">
        {t('catalog.leadStart')}
        <span className="text-mint">{t('catalog.leadMeasure')}</span>
        {t('catalog.leadComma')}
        <span className="text-mint">{t('catalog.leadFix')}</span>
        {t('catalog.leadAnd')}
        <span className="text-mint">{t('catalog.leadProve')}</span>
        {t('catalog.leadEnd')}
      </p>

      <div className="mt-9 flex animate-rise flex-wrap gap-3 [animation-delay:60ms] sm:gap-x-4.5">
        <Link
          {...sectionLink('skills')}
          className="button press button-primary"
        >
          {t('catalog.browse')}
        </Link>

        <Link
          {...sectionLink('como-usar')}
          className="button press button-quiet"
        >
          {t('catalog.howTo')}

          <Icon
            name="external"
            className="size-4"
          />
        </Link>
      </div>
    </div>
  )
}

/** The promise on the left, and on the right real audits closing one row after the other. */
export const CatalogHero = ({ scenes, latest }: CatalogHeroProps) => {
  return (
    <section
      aria-labelledby="hero-title"
      className="relative mx-auto max-w-page px-gutter pt-28 pb-14 lg:pt-37.5 lg:pb-22.5 xl:h-176 xl:py-0"
    >
      <NewsFlag item={latest} />

      <HeroText />

      <HeroAudits scenes={scenes} />
    </section>
  )
}
