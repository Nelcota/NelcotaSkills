import { t } from '#shared/i18n'

import type { SkillSummary } from '../catalog.types'
import { useRevealFocus } from '../hooks/use-reveal-focus'
import { SkillCard } from './skill-card'

type SkillGridProps = {
  skills: readonly SkillSummary[]
  isExpanded: boolean
  onExpand: () => void
}

/** Full rows with two and with three columns. */
const FIRST_SKILLS = 12

/**
 * The first skills, and a button for the rest. The rest stay in the page, hidden: the build finds
 * every skill page by following these links, and so do search engines.
 */
export const SkillGrid = ({ skills, isExpanded, onExpand }: SkillGridProps) => {
  const { listRef, askFocus } = useRevealFocus(isExpanded, FIRST_SKILLS)

  const hasMore = !isExpanded && skills.length > FIRST_SKILLS

  const expand = () => {
    askFocus()
    onExpand()
  }

  return (
    <div className="flex flex-col items-center gap-8">
      <ul
        ref={listRef}
        className="grid w-full gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3"
      >
        {skills.map((skill, position) => (
          <li
            key={skill.name}
            hidden={!isExpanded && position >= FIRST_SKILLS}
          >
            <SkillCard skill={skill} />
          </li>
        ))}
      </ul>

      {hasMore && (
        <button
          type="button"
          onClick={expand}
          className="inline-flex h-button press items-center rounded-button border border-border-strong bg-card px-3.5 text-button text-text hover:bg-surface"
        >
          {t('catalog.showAll', { count: skills.length })}
        </button>
      )}
    </div>
  )
}
