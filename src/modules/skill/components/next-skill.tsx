import { Link } from '@tanstack/react-router'

import { t } from '#shared/i18n'
import { ActingIcon, Icon } from '#shared/ui'

import { findNeighbors } from '../skill.service'
import type { SkillView } from '../skill.types'

type NextSkillProps = {
  skills: readonly SkillView[]
  name: string
}

/** Who is not sure yet goes on to the next one instead of leaving. */
export const NextSkill = ({ skills, name }: NextSkillProps) => {
  const neighbors = findNeighbors(skills, name)

  if (neighbors === null) return null

  const { next } = neighbors

  return (
    <Link
      to="/skills/$name"
      params={{ name: next.name }}
      className="group page flex flex-col items-center gap-3 text-center -outline-offset-2"
    >
      <span className="text-muted">{t('skill.nextSkill')}</span>

      <span className="flex items-center gap-4 text-page text-balance max-sm:flex-col max-sm:gap-3">
        <ActingIcon
          icon={next.icon}
          className="size-9 text-accent lg:size-12"
        />

        {next.title}

        <Icon
          name="arrow"
          className="size-7 transition-transform group-hover:translate-x-1.5 max-sm:hidden"
        />
      </span>
    </Link>
  )
}
