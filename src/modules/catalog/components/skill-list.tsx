import { t } from '#shared/i18n'

import type { SkillSummary } from '../catalog.types'
import { useRevealFocus } from '../hooks/use-reveal-focus'
import { SkillRow } from './skill-row'

type SkillListProps = {
  skills: readonly SkillSummary[]
  /** The name of the skill in the panel. */
  shown: string | null
  onSee: (name: string) => void
  isExpanded: boolean
  onExpand: () => void
}

/** What fits beside the panel without scrolling past it. */
const FIRST_SKILLS = 12

/**
 * The first skills, and a button for the rest. The rest stay in the page, hidden: the build finds
 * every skill page by following these links, and so do search engines.
 */
export const SkillList = (props: SkillListProps) => {
  const { skills, shown, onSee, isExpanded, onExpand } = props

  const { listRef, askFocus } = useRevealFocus(isExpanded, FIRST_SKILLS)

  const hasMore = !isExpanded && skills.length > FIRST_SKILLS

  const expand = () => {
    askFocus()
    onExpand()
  }

  return (
    <div className="mt-4 flex flex-col items-center gap-6">
      <ul
        ref={listRef}
        aria-label={t('app.catalogLink')}
        className="w-full"
      >
        {skills.map((skill, position) => (
          <li
            key={skill.name}
            hidden={!isExpanded && position >= FIRST_SKILLS}
          >
            <SkillRow
              skill={skill}
              isShown={skill.name === shown}
              onSee={() => onSee(skill.name)}
            />
          </li>
        ))}
      </ul>

      {hasMore && (
        <button
          type="button"
          onClick={expand}
          className="button press button-quiet"
        >
          {t('catalog.showAll', { count: skills.length })}
        </button>
      )}
    </div>
  )
}
