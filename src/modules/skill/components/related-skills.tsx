import { Link } from '@tanstack/react-router'

import { t } from '#shared/i18n'
import { Icon, NotchHeading } from '#shared/ui'

import type { RelatedSkill } from '../skill.types'

type RelatedSkillsProps = {
  skills: readonly RelatedSkill[]
}

/** The other skills of the category, for who came for one thing and may need the next. */
export const RelatedSkills = ({ skills }: RelatedSkillsProps) => {
  if (skills.length === 0) return null

  return (
    <section
      aria-labelledby="related-title"
      className="pt-section"
    >
      <div className="tray mt-12 lg:mt-section">
        <NotchHeading
          id="related-title"
          title={t('skill.relatedTitle')}
        />

        <ul className="grid gap-2.5 lg:auto-cols-fr lg:grid-flow-col lg:gap-6">
          {skills.map(({ name, icon, headline }) => (
            <li key={name}>
              <Link
                to="/skills/$name"
                params={{ name }}
                className="group flex h-full flex-col rounded-card border border-border bg-card px-6 py-6.5 transition-colors hover:border-border-strong lg:px-10 lg:py-9"
              >
                <Icon
                  name={icon ?? 'folder'}
                  className="size-7 text-mint"
                />

                <h3 className="mt-5.5 font-mono text-body text-text transition-colors group-hover:text-mint">
                  {name}
                </h3>

                <p className="mt-2 max-w-md text-body text-text-muted">{headline}</p>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
