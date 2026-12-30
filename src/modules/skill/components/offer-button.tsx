import { Link } from '@tanstack/react-router'

import { t } from '#shared/i18n'

import type { SkillView } from '../skill.types'

type OfferButtonProps = {
  skill: SkillView
}

/** The one thing to do about a skill: install a free one, or subscribe for the others. */
export const OfferButton = ({ skill }: OfferButtonProps) => {
  if (skill.isFree) {
    return (
      <Link
        to="/gratis"
        search={{ skill: skill.name }}
        className="button px-8 button-buy max-sm:w-full"
      >
        {t('skill.install')}
      </Link>
    )
  }

  return (
    <Link
      to="/criar-conta"
      className="button px-8 button-buy max-sm:w-full"
    >
      {t('app.subscribe')}
    </Link>
  )
}
