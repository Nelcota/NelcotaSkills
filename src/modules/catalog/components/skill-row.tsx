import { Link } from '@tanstack/react-router'

import { formatSize } from '#shared/format'
import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

import type { SkillSummary } from '../catalog.types'

type SkillRowProps = {
  skill: SkillSummary
  /** Whether the panel beside the list is showing this skill. */
  isShown: boolean
  /** The pointer or the focus came to this row. */
  onSee: () => void
}

/** One line of the catalog: a link to the skill that also brings it to the panel beside it. */
export const SkillRow = ({ skill, isShown, onSee }: SkillRowProps) => {
  return (
    <Link
      to="/skills/$name"
      params={{ name: skill.name }}
      viewTransition
      aria-label={t('catalog.openSkill', { name: skill.name })}
      data-shown={isShown || undefined}
      onPointerEnter={onSee}
      onFocus={onSee}
      className="group grid min-h-14 grid-cols-[1.75rem_minmax(0,1fr)_auto] items-center border-b border-line px-2 text-label text-text-muted transition-colors md:grid-cols-[1.875rem_11rem_minmax(0,1fr)_auto] md:px-4.5 xl:min-h-13 xl:grid-cols-[1.875rem_11rem_minmax(0,1fr)_8.875rem_4.5rem] xl:data-shown:rounded-row xl:data-shown:border-transparent xl:data-shown:bg-raised xl:data-shown:text-text-soft"
    >
      <Icon
        name={skill.icon ?? 'folder'}
        className="size-4.5"
      />

      {/* Shares its view transition name with the name at the top of the skill page. */}
      <span
        style={{ viewTransitionName: `skill-${skill.name}` }}
        className="truncate font-medium text-text transition-colors group-hover:text-mint xl:group-data-shown:text-mint"
      >
        {skill.name}
      </span>

      <span className="truncate pr-5 max-md:hidden">{skill.headline ?? skill.description}</span>

      <span className="truncate pr-4 max-xl:hidden">{skill.category}</span>

      <span className="text-right whitespace-nowrap tabular-nums">
        {formatSize(skill.size)}
      </span>
    </Link>
  )
}
