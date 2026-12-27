import { shortName } from '#shared/format'
import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

import type { SkillSummary } from '../catalog.types'
import { useRevealFocus } from '../hooks/use-reveal-focus'

type SkillKeysProps = {
  skills: readonly SkillSummary[]
  /** The name of the skill in the card under the keys. */
  shown: string
  onPick: (name: string) => void
  isExpanded: boolean
  onExpand: () => void
}

type KeyProps = {
  skill: SkillSummary
  isShown: boolean
  onPick: () => void
}

/** Two rows on a wide screen, with the card still in sight under them. */
const FIRST_SKILLS = 12

/** One skill as a key: pressing it brings the skill to the card. */
const Key = ({ skill, isShown, onPick }: KeyProps) => {
  const short = shortName(skill.name)
  const prefix = skill.name.slice(0, skill.name.length - short.length)

  return (
    <button
      type="button"
      aria-pressed={isShown}
      onClick={onPick}
      className="group flex h-28 w-full press flex-col justify-between rounded-window border border-border bg-linear-to-b from-surface to-card p-3 text-left text-text-soft hover:border-border-strong hover:text-text aria-pressed:border-button aria-pressed:bg-button aria-pressed:bg-none aria-pressed:text-on-primary md:h-44 md:p-5.5"
    >
      <Icon
        name={skill.icon ?? 'folder'}
        className="size-6.5 text-text-muted group-aria-pressed:text-on-primary md:size-8.5"
      />

      {/* Shares its view transition name with the name at the top of the skill page. */}
      <span
        style={{ viewTransitionName: `skill-${skill.name}` }}
        className="text-note font-medium wrap-anywhere md:text-label"
      >
        <span className="max-md:hidden">{prefix}</span>

        {short}
      </span>
    </button>
  )
}

/** The first skills as keys, and a button for the rest. */
export const SkillKeys = (props: SkillKeysProps) => {
  const { skills, shown, onPick, isExpanded, onExpand } = props

  const { listRef, askFocus } = useRevealFocus(isExpanded, FIRST_SKILLS)

  const hasMore = !isExpanded && skills.length > FIRST_SKILLS

  const expand = () => {
    askFocus()
    onExpand()
  }

  return (
    <div className="flex flex-col items-center gap-4">
      <ul
        ref={listRef}
        aria-label={t('app.catalogLink')}
        className="grid w-full grid-cols-3 gap-2 md:grid-cols-4 md:gap-3.5 xl:grid-cols-6"
      >
        {skills.map((skill, position) => (
          <li
            key={skill.name}
            hidden={!isExpanded && position >= FIRST_SKILLS}
          >
            <Key
              skill={skill}
              isShown={skill.name === shown}
              onPick={() => onPick(skill.name)}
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
