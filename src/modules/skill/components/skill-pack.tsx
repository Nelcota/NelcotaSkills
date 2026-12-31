import { Link } from '@tanstack/react-router'

import { ActingIcon } from '#shared/ui'

import type { SkillView } from '../skill.types'

type SkillPackProps = {
  skills: readonly SkillView[]
  /** The one of this page, lit among the others. */
  current?: string
}

/** Everything the subscription brings, each one a way to its own page. */
export const SkillPack = ({ skills, current }: SkillPackProps) => {
  return (
    <ul className="grid gap-x-6 sm:grid-cols-2">
      {skills
        .filter(({ isFree }) => !isFree)
        .map(({ name, title, icon }) => (
          <li key={name}>
            <Link
              to="/skills/$name"
              params={{ name }}
              className="group flex min-h-12 items-center gap-3 text-lead hover:text-info"
            >
              <ActingIcon
                icon={icon}
                className={`size-5.5 ${name === current ? 'text-accent' : 'text-info'}`}
              />

              {title}
            </Link>
          </li>
        ))}
    </ul>
  )
}
