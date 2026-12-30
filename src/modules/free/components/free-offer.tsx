import { Link } from '@tanstack/react-router'

import { SkillPack, type SkillView } from '#modules/skill'
import { PLAN_PRICES } from '#shared/backend'
import { formatMoney } from '#shared/format'
import { t } from '#shared/i18n'

type FreeOfferProps = {
  skills: readonly SkillView[]
}

/** The end of the page: what the free skills leave out, and what everything costs. */
export const FreeOffer = ({ skills }: FreeOfferProps) => {
  return (
    <section
      aria-labelledby="offer-title"
      className="tile grid gap-10 p-6 tile-warm lg:grid-cols-[2fr_3fr] lg:gap-14 lg:p-9"
    >
      <div>
        <h2
          id="offer-title"
          className="text-heading"
        >
          {t('free.liked')} <span className="inline-block">{t('free.takeOthers')}</span>
        </h2>

        <p className="mt-6 text-page whitespace-nowrap">{formatMoney(PLAN_PRICES.monthly)}</p>

        <p className="mt-1.5 text-info">
          {t('skill.planPrice', { price: formatMoney(PLAN_PRICES.yearly) })}
        </p>

        <Link
          to="/criar-conta"
          className="mt-8 button px-8 button-buy max-sm:w-full"
        >
          {t('free.subscribe')}
        </Link>

        <p className="mt-4 text-note text-info">{t('free.refund')}</p>
      </div>

      <SkillPack skills={skills} />
    </section>
  )
}
