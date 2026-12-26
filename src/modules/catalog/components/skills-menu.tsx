import { Link } from '@tanstack/react-router'
import { useId } from 'react'

import { t } from '#shared/i18n'
import { sectionLink } from '#shared/router'
import { Icon } from '#shared/ui'

import type { SkillGroup, SkillsMenuData } from '../catalog.types'

type SkillsMenuProps = {
  menu: SkillsMenuData
}

type GroupProps = {
  group: SkillGroup
}

const Group = ({ group }: GroupProps) => {
  const titleId = useId()

  return (
    <div>
      <p
        id={titleId}
        className="mb-1.5 text-label font-medium text-text"
      >
        {group.category ?? t('catalog.otherCategory')}
      </p>

      <ul aria-labelledby={titleId}>
        {group.names.map((name) => (
          <li key={name}>
            <Link
              to="/skills/$name"
              params={{ name }}
              className="flex min-h-9 items-center text-label text-text-muted transition-colors hover:text-text"
            >
              {name}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** What the Skills item of the navbar drops: every category in a column of its own. */
export const SkillsMenu = ({ menu }: SkillsMenuProps) => {
  return (
    <div className="mx-auto max-w-page px-gutter pt-7.5 pb-5">
      {menu.groups.length === 0 && (
        <p className="text-label text-text-muted">{t('catalog.countZero')}</p>
      )}

      <div className="grid grid-cols-4 gap-8">
        {menu.groups.map((group) => (
          <Group
            key={group.category}
            group={group}
          />
        ))}
      </div>

      <Link
        {...sectionLink('skills')}
        className="mt-4 inline-flex min-h-11 items-center gap-2 text-label font-medium text-text transition-colors hover:text-mint"
      >
        {t('catalog.menuAll')}

        <Icon
          name="arrow"
          className="size-4"
        />
      </Link>
    </div>
  )
}
