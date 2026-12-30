import { PLAN_PRICES } from '#shared/backend'
import { formatMoney } from '#shared/format'
import { t } from '#shared/i18n'
import { ActingIcon } from '#shared/ui'

import type { SkillView } from '../skill.types'
import { OfferButton } from './offer-button'

type SkillHeroProps = {
  skill: SkillView
}

/** The promise of the skill, large and in the middle, with the way to get it right under it. */
export const SkillHero = ({ skill }: SkillHeroProps) => {
  return (
    <header className="page flex flex-col items-center pt-14 text-center lg:pt-24">
      <p
        key={skill.name}
        className="flex items-center gap-3 text-subheading"
      >
        <ActingIcon
          icon={skill.icon}
          isPlaying
          className="size-7 text-accent"
        />

        {skill.title}
      </p>

      <h1 className="mt-5 min-h-[2.04em] max-w-form-wide text-hero text-balance">
        {skill.line}
      </h1>

      <p className="mt-5 max-w-form text-lead text-balance text-info">{skill.use}</p>

      <div className="mt-8">
        <OfferButton skill={skill} />
      </div>

      <p className="mt-4 text-note text-muted">
        {skill.isFree
          ? t('skill.freeNote')
          : t('skill.packPrice', { price: formatMoney(PLAN_PRICES.monthly) })}
      </p>
    </header>
  )
}
