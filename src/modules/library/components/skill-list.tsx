import { Link } from '@tanstack/react-router'

import { backend } from '#shared/backend'
import { groupByCategory } from '#shared/catalog'
import { t } from '#shared/i18n'
import { ActingIcon, Icon } from '#shared/ui'

import { skillLinkId } from '../hooks/use-skill-focus'
import type { LibrarySkill } from '../library.types'

type SkillListProps = {
  skills: readonly LibrarySkill[]
  /** Whether the paid skills are closed. */
  isLocked: boolean
  /** The ones already seen, whose marks are gone. */
  opened: readonly string[]
}

type SkillLinkProps = {
  skill: LibrarySkill
  isLocked: boolean
  hasBadge: boolean
}

const SkillLink = ({ skill, isLocked, hasBadge }: SkillLinkProps) => {
  return (
    <Link
      id={skillLinkId(skill.name)}
      to="/minhas-skills"
      search={{ skill: skill.name }}
      onClick={() => void backend.library.markOpened([skill.name])}
      className="group -mx-3 flex min-h-12 items-center gap-3.5 rounded-row px-3 text-lead hover:bg-raised sm:whitespace-nowrap wide:gap-3 wide:text-body"
    >
      <ActingIcon
        icon={skill.icon}
        className="size-5 text-muted group-hover:text-text"
      />

      <span className={`min-w-0 ${isLocked ? 'text-muted' : ''}`}>{skill.title}</span>

      {hasBadge && (
        <span className="size-2 rounded-pill bg-accent">
          <span className="sr-only">
            {t(skill.badge === 'new' ? 'library.new' : 'library.updated')}
          </span>
        </span>
      )}

      {isLocked && (
        <span className="ml-auto">
          <Icon
            name="lock"
            className="size-4.5 text-muted"
          />

          <span className="sr-only">{t('library.locked')}</span>
        </span>
      )}
    </Link>
  )
}

/** The skills by subject, only by name: what each one does is one click away. */
export const SkillList = ({ skills, isLocked, opened }: SkillListProps) => {
  const openedNames = new Set(opened)

  return (
    <nav
      aria-label={t('library.list')}
      className="grid gap-x-6 gap-y-9 px-gutter pt-2 pb-12 md:grid-cols-2 lg:px-7 wide:grid-cols-4"
    >
      {groupByCategory(skills).map(({ category, items }) => (
        <section key={category}>
          <h2 className="mb-3 text-muted">{category}</h2>

          <ul>
            {items.map((skill) => {
              const isClosed = isLocked && !skill.isFree

              return (
                <li key={skill.name}>
                  <SkillLink
                    skill={skill}
                    isLocked={isClosed}
                    hasBadge={skill.badge !== null && !isClosed && !openedNames.has(skill.name)}
                  />
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </nav>
  )
}
