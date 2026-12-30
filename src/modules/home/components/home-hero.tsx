import { Link } from '@tanstack/react-router'
import { type RefObject, useRef } from 'react'

import { PLAN_PRICES } from '#shared/backend'
import { formatMoney } from '#shared/format'
import { t } from '#shared/i18n'
import { useArrival } from '#shared/motion'
import { isCalm } from '#shared/ui'

import { SwappingLogo } from './swapping-logo'

/** It opens as it leaves: the two words go apart along the cut of the mark. */
const useLeaving = (hero: RefObject<HTMLElement | null>) => {
  useArrival(hero, {
    from: 0,
    length: 1.6,
    onProgress: (progress) => {
      // With less motion a piece is told it has arrived, and this one leaves: it stays instead.
      if (isCalm()) return

      const leaving = Math.min(1, Math.max(0, (progress - 0.725) / 0.275))

      hero.current?.style.setProperty('--leaving', String(leaving))
    },
  })
}

type HomeHeroProps = {
  logo: RefObject<HTMLSpanElement | null>
  assistant: { now: number; before: number | null }
}

/** The name of the product with an assistant inside it, what it does and the two ways in. */
export const HomeHero = ({ logo, assistant }: HomeHeroProps) => {
  const hero = useRef<HTMLElement>(null)

  useLeaving(hero)

  return (
    <section
      ref={hero}
      className="home-hero"
    >
      <h1 aria-label={t('app.name')}>
        <span aria-hidden="true">
          <span className="home-hero-left">{t('home.nameStart')}</span>{' '}
          <SwappingLogo
            ref={logo}
            {...assistant}
          />{' '}
          <span className="home-hero-right">{t('home.nameEnd')}</span>
        </span>
      </h1>

      <p className="home-hero-rest home-promise mt-6">{t('home.title')}</p>

      <p className="home-hero-rest mt-4 max-w-task text-lead text-balance text-muted">
        {t('home.lead')}
      </p>

      <p className="home-hero-rest mt-9 flex w-full flex-wrap justify-center gap-3">
        <Link
          to="/"
          hash="skills"
          className="button px-5 button-light max-sm:flex-auto md:px-7"
        >
          {t('home.seeSkills')}
        </Link>

        <Link
          to="/gratis"
          className="button px-5 button-outline max-sm:flex-auto md:px-7"
        >
          {t('home.installFree')}
        </Link>
      </p>

      <p className="home-hero-rest mt-6 text-muted">
        {t('home.price', { price: formatMoney(PLAN_PRICES.monthly) })}
      </p>
    </section>
  )
}
