import { Link } from '@tanstack/react-router'

import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

import type { SkillSummary } from '../catalog.types'

type SkillCardProps = {
  skill: SkillSummary
}

const Meta = ({ skill }: SkillCardProps) => {
  const hasShowcase = skill.showcaseCount > 0

  if (skill.category === null && !hasShowcase) return null

  return (
    <p className="mt-4 flex items-center justify-between gap-3 text-note text-text-muted">
      <span>{skill.category}</span>

      {hasShowcase && <span className="text-mint">{t('catalog.showcase')}</span>}
    </p>
  )
}

/** A small card, so a long catalog can be read at a glance: the name and what the skill solves. */
export const SkillCard = ({ skill }: SkillCardProps) => {
  return (
    <article className="group relative flex h-full flex-col rounded-card border border-border bg-surface p-5 transition-[border-color,scale] duration-160 ease-out hover:border-border-strong has-[a:active]:scale-99">
      <div className="flex items-center justify-between gap-3">
        {/* Shares its view transition name with the skill page's name pill, which it morphs into. */}
        <h3
          className="min-w-0 font-mono text-body wrap-anywhere text-text"
          style={{ viewTransitionName: `skill-${skill.name}` }}
        >
          <Link
            to="/skills/$name"
            params={{ name: skill.name }}
            viewTransition
            aria-label={t('catalog.openSkill', { name: skill.name })}
            className="after:absolute after:inset-0 after:rounded-card focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-mint"
          >
            {skill.name}
          </Link>
        </h3>

        <Icon
          name="arrow"
          className="size-4 shrink-0 text-text-muted transition-[color,translate] group-hover:translate-x-1 group-hover:text-text"
        />
      </div>

      <p className="mt-2 line-clamp-3 grow text-body text-text-muted">
        {skill.headline ?? skill.description}
      </p>

      <Meta skill={skill} />
    </article>
  )
}
