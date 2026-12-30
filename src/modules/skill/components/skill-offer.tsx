import type { ReactNode } from 'react'

import { PLAN_PRICES } from '#shared/backend'
import { formatMoney } from '#shared/format'
import { t } from '#shared/i18n'

import { WORKS_WITH } from '../skill.service'
import type { SkillView } from '../skill.types'
import { OfferButton } from './offer-button'
import { SkillPack } from './skill-pack'

type SkillOfferProps = {
  skill: SkillView
}

type DetailProps = {
  label: string
  children: ReactNode
}

const Detail = ({ label, children }: DetailProps) => {
  return (
    <div>
      <dt className="text-note text-info">{label}</dt>
      <dd className="mt-1.5">{children}</dd>
    </div>
  )
}

const Details = ({ skill }: SkillOfferProps) => {
  return (
    <dl className="flex flex-wrap gap-x-16 gap-y-6">
      <Detail label={t('skill.worksWith')}>
        <span className="flex gap-3">
          {WORKS_WITH.map(({ name, logo }) => (
            <img
              key={name}
              src={logo}
              alt={name}
              title={name}
              width={24}
              height={24}
            />
          ))}
        </span>
      </Detail>

      <Detail label={t('skill.needs')}>{t('skill.node')}</Detail>

      {!skill.isFree && <Detail label={t('skill.refund')}>{t('skill.refundTime')}</Detail>}
    </dl>
  )
}

const Price = ({ skill }: SkillOfferProps) => {
  return (
    <div>
      <h2 className="max-w-form text-heading text-balance">
        {t(skill.isFree ? 'skill.offerFree' : 'skill.offerPack')}
      </h2>

      <p className="mt-6 text-page whitespace-nowrap">
        {skill.isFree ? t('ui.free') : formatMoney(PLAN_PRICES.monthly)}

        {!skill.isFree && (
          <small className="ml-2 text-lead tracking-normal text-info">
            {t('skill.perMonth')}
          </small>
        )}
      </p>

      <div className="mt-8">
        <OfferButton skill={skill} />
      </div>
    </div>
  )
}

/** The end of the page: what it costs and all it brings, once the person saw what it does. */
export const SkillOffer = ({
  skill,
  skills,
}: SkillOfferProps & { skills: readonly SkillView[] }) => {
  return (
    <section
      aria-label={t('skill.use')}
      className="page"
    >
      <div className="tile grid gap-10 p-7 tile-warm lg:p-14">
        <div className="grid gap-10 lg:grid-cols-2 lg:gap-20">
          <Price skill={skill} />

          {!skill.isFree && (
            <SkillPack
              skills={skills}
              current={skill.name}
            />
          )}
        </div>

        <Details skill={skill} />
      </div>
    </section>
  )
}
