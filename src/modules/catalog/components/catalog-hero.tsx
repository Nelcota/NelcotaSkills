import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import { t } from '#shared/i18n'
import { sectionLink } from '#shared/router'

type CatalogHeroProps = {
  /** The before and after examples, which rise over the horizon. */
  children: ReactNode
}

/** The lit edge of a planet in film grain, behind the words and the tray. */
const Horizon = () => {
  return (
    <div
      aria-hidden="true"
      className="absolute top-93 left-1/2 -z-10 h-101.5 w-295 -translate-x-1/2 overflow-hidden mask-x-from-75% lg:top-111 lg:h-163.5 lg:w-475"
    >
      <span className="grain absolute top-0 left-1/2 aspect-square w-4/3 -translate-x-1/2 horizon" />
    </div>
  )
}

const Lead = () => {
  return (
    <p className="mt-4.5 max-w-124 animate-rise text-subtitle text-balance text-text-soft [animation-delay:30ms] lg:mt-6 lg:max-w-160">
      {t('catalog.leadStart')}
      <span className="text-mint">{t('catalog.leadMeasure')}</span>
      {t('catalog.leadComma')}
      <span className="text-mint">{t('catalog.leadFix')}</span>
      {t('catalog.leadAnd')}
      <span className="text-mint">{t('catalog.leadProve')}</span>
      {t('catalog.leadEnd')}
    </p>
  )
}

const Actions = () => {
  return (
    <div className="mt-6 flex animate-rise flex-wrap justify-center gap-2 [animation-delay:60ms] sm:gap-3.5 lg:mt-7.5">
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
      </Link>
    </div>
  )
}

/** The promise in the middle of the page, and the proof of it right under. */
export const CatalogHero = ({ children }: CatalogHeroProps) => {
  return (
    <div className="relative isolate">
      <Horizon />

      <section
        aria-labelledby="hero-title"
        className="flex flex-col items-center px-gutter pt-16 pb-18 text-center lg:pt-28 lg:pb-34.5"
      >
        <h1
          id="hero-title"
          className="max-w-[9.5em] animate-rise text-display text-balance text-text"
        >
          {t('catalog.title')}
        </h1>

        <Lead />

        <Actions />
      </section>

      {children}
    </div>
  )
}
