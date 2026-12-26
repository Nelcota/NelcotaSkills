import { Link } from '@tanstack/react-router'
import { useId } from 'react'

import { shortName } from '#shared/format'
import { t } from '#shared/i18n'
import { sectionLink } from '#shared/router'
import { Icon } from '#shared/ui'

import type { MenuSkill, SkillGroup, SkillsMenuData } from '../catalog.types'

type SkillsMenuProps = {
  menu: SkillsMenuData
}

type SkillItemProps = {
  skill: MenuSkill
}

type GroupProps = {
  group: SkillGroup
}

type FeaturedProps = {
  featured: SkillsMenuData['featured']
}

/** The name without the prefix they all share, and what the skill cares about. */
const SkillItem = ({ skill }: SkillItemProps) => {
  return (
    <li>
      <Link
        to="/skills/$name"
        params={{ name: skill.name }}
        className="group flex min-h-11 items-center gap-3 rounded-row px-3 text-label transition-colors hover:bg-raised"
      >
        <Icon
          name={skill.icon ?? 'folder'}
          className="size-5 shrink-0 text-text-muted transition-colors group-hover:text-mint"
        />

        <span className="min-w-21 font-medium whitespace-nowrap text-text">
          {shortName(skill.name)}
        </span>

        <span className="truncate text-text-muted">{skill.tagline}</span>
      </Link>
    </li>
  )
}

const Group = ({ group }: GroupProps) => {
  const titleId = useId()

  return (
    <div className="min-w-0">
      <p
        id={titleId}
        className="mb-1.5 px-3 text-note text-text-muted"
      >
        {group.category ?? t('catalog.otherCategory')}
      </p>

      <ul aria-labelledby={titleId}>
        {group.skills.map((skill) => (
          <SkillItem
            key={skill.name}
            skill={skill}
          />
        ))}
      </ul>
    </div>
  )
}

/** One skill to start with, for who does not know what to look for. */
const Featured = ({ featured }: FeaturedProps) => {
  if (featured === null) return null

  return (
    <Link
      to="/skills/$name"
      params={{ name: featured.name }}
      className="group relative isolate flex flex-col overflow-hidden rounded-window border border-border bg-card p-6 transition-colors hover:border-border-strong max-xl:hidden"
    >
      <span
        aria-hidden="true"
        className="grain absolute top-2/5 -right-24 -z-1 size-56 halo"
      />

      <span className="text-note text-text-muted">{t('catalog.menuStart')}</span>

      <span className="mt-3 text-subtitle text-pretty text-text">
        {featured.headline ?? featured.name}
      </span>

      <span className="mt-auto flex items-center gap-2 text-label font-medium text-text transition-colors group-hover:text-mint">
        {featured.name}

        <Icon
          name="arrow"
          className="size-4"
        />
      </span>
    </Link>
  )
}

/** What the Skills item of the navbar drops: every skill by category, and one to start with. */
export const SkillsMenu = ({ menu }: SkillsMenuProps) => {
  return (
    <div className="grid grid-cols-1 gap-2.5 p-2.5 xl:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="rounded-window border border-border bg-card px-[calc(var(--spacing-gutter)-3.1875rem)] pt-6 pb-3">
        {/* The rows start on the same line as the logo in the bar. */}
        {menu.groups.length === 0 && (
          <p className="px-3 text-label text-text-muted">{t('catalog.countZero')}</p>
        )}

        <div className="grid grid-cols-2 gap-x-6 gap-y-5">
          {menu.groups.map((group) => (
            <Group
              key={group.category}
              group={group}
            />
          ))}
        </div>

        <Link
          {...sectionLink('skills')}
          className="mx-3 mt-4 flex min-h-12 items-center justify-between border-t border-line pt-3 text-label font-medium text-text transition-colors hover:text-mint"
        >
          {t('catalog.menuAll')}

          <Icon
            name="arrow"
            className="size-4"
          />
        </Link>
      </div>

      <Featured featured={menu.featured} />
    </div>
  )
}
