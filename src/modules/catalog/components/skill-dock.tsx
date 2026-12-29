import { shortName } from '#shared/format'
import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

import type { SkillSummary } from '../catalog.types'
import { useDock } from '../hooks/use-dock'

type SkillDockProps = {
  skills: readonly SkillSummary[]
  /** The name of the skill in the card over the dock. */
  shown: string
  onPick: (name: string) => void
}

type DockItemProps = {
  skill: SkillSummary
  isShown: boolean
  onPick: () => void
}

/** One skill in the dock, with what it found floating over it. */
const DockItem = ({ skill, isShown, onPick }: DockItemProps) => {
  const { name, icon, finding } = skill
  const short = shortName(name)

  return (
    <li
      data-skill={name}
      data-shown={isShown || undefined}
      className="dock-item"
    >
      {/* The card says it too, so this one is only for the eye. */}
      {finding !== null && (
        <span
          aria-hidden="true"
          className="dock-note"
        >
          {finding.before}
        </span>
      )}

      <button
        type="button"
        aria-pressed={isShown}
        onClick={onPick}
        className="group/key dock-key"
      >
        <span className="grid size-13 place-items-center rounded-field border border-border-strong bg-linear-to-b from-raised to-surface text-text-soft transition-colors group-hover/key:text-text group-aria-pressed/key:border-button group-aria-pressed/key:bg-button group-aria-pressed/key:bg-none group-aria-pressed/key:text-on-primary lg:size-14">
          <Icon
            name={icon ?? 'folder'}
            className="size-6.5"
          />
        </span>

        {/* Shares its view transition name with the name at the top of the skill page. */}
        <span
          style={{ viewTransitionName: `skill-${name}` }}
          className="text-note font-medium whitespace-nowrap text-text-muted transition-colors group-hover/key:text-text group-aria-pressed/key:text-text"
        >
          <span className="sr-only">{name.slice(0, name.length - short.length)}</span>

          {short}
        </span>
      </button>
    </li>
  )
}

/**
 * Every skill in one row, as in the dock of a desktop: pressing one brings it to the card. On a
 * narrow screen it stays at the foot of the screen while the catalog is in sight, and scrolls sideways.
 */
export const SkillDock = ({ skills, shown, onPick }: SkillDockProps) => {
  const { barRef, onPointerMove, onPointerLeave } = useDock(shown)

  return (
    <div className="dock">
      <ul
        ref={barRef}
        aria-label={t('app.catalogLink')}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
        className="dock-bar"
      >
        {skills.map((skill) => (
          <DockItem
            key={skill.name}
            skill={skill}
            isShown={skill.name === shown}
            onPick={() => onPick(skill.name)}
          />
        ))}
      </ul>
    </div>
  )
}
