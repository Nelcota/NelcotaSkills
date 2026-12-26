import { Link } from '@tanstack/react-router'

import { t } from '#shared/i18n'

import type { SkillsMenuData } from '../catalog.types'

type FooterSkillsProps = {
  menu: SkillsMenuData
}

/** The skills in the footer, a column for each category. */
export const FooterSkills = ({ menu }: FooterSkillsProps) => {
  return menu.groups.map(({ category, skills }) => (
    <div key={category}>
      <p className="mb-3 text-headline text-text">{category ?? t('catalog.otherCategory')}</p>

      <ul>
        {skills.map(({ name }) => (
          <li key={name}>
            <Link
              to="/skills/$name"
              params={{ name }}
              className="flex min-h-11 items-center transition-colors hover:text-text lg:min-h-8.5"
            >
              {name}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  ))
}
