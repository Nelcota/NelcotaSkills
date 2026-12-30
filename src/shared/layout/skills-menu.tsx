import { Link } from '@tanstack/react-router'
import { type MouseEvent, useId } from 'react'

import type { SkillIcon } from '#contract'
import { groupByCategory } from '#shared/catalog'
import { t } from '#shared/i18n'
import { SkillDrawing } from '#shared/illustration'
import { Icon } from '#shared/ui'

export type MenuSkill = {
  name: string
  title: string
  icon: SkillIcon | null
  category: string | null
  isFree: boolean
}

type SkillsMenuProps = {
  skills: readonly MenuSkill[]
  /** The look of a word in the bar. */
  className: string
}

const close = (event: MouseEvent<HTMLElement>) => {
  event.currentTarget.closest<HTMLElement>('[popover]')?.hidePopover()
}

const MenuItem = ({ skill }: { skill: MenuSkill }) => {
  return (
    <Link
      to="/skills/$name"
      params={{ name: skill.name }}
      onClick={close}
      className="group flex min-h-13 items-center gap-3 rounded-box px-2 hover:bg-raised"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-row bg-raised text-info group-hover:bg-selected">
        <Icon
          name={skill.icon ?? 'document'}
          className="size-4.5"
        />
      </span>

      <span className="text-note leading-tight font-medium">{skill.title}</span>

      {skill.isFree && (
        <span className="ml-auto text-note text-info lg:ml-0">{t('ui.free')}</span>
      )}
    </Link>
  )
}

const FreeStrip = () => {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-edge px-5 py-4 lg:px-6">
      <p className="text-note text-muted">{t('app.menuFree')}</p>

      <Link
        to="/gratis"
        onClick={close}
        className="button button-small button-outline"
      >
        {t('app.menuInstall')}
      </Link>
    </div>
  )
}

/**
 * The skills behind the word in the bar, by subject, each with its icon. A popover, so Escape and
 * a click outside close it.
 */
export const SkillsMenu = ({ skills, className }: SkillsMenuProps) => {
  const id = useId()

  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        className={className}
        style={{ anchorName: '--skills-menu' }}
      >
        {t('app.skills')}

        <Icon
          name="down"
          className="size-4"
        />
      </button>

      <div
        id={id}
        popover="auto"
        style={{ positionAnchor: '--skills-menu' }}
        className="skills-menu panel text-text shadow-menu"
      >
        <div className="grid gap-x-4 gap-y-6 px-3 py-5 lg:grid-cols-4 lg:px-4 lg:py-6">
          {groupByCategory(skills).map(({ category, items }) => (
            <section key={category}>
              <SkillDrawing
                icon={items[0]?.icon ?? 'document'}
                className="mb-3 -ml-0.5 hidden w-40 text-edge-strong lg:block"
              />

              <h2 className="mb-2 px-2 text-note text-muted">{category}</h2>

              {items.map((skill) => (
                <MenuItem
                  key={skill.name}
                  skill={skill}
                />
              ))}
            </section>
          ))}
        </div>

        <FreeStrip />
      </div>
    </>
  )
}
