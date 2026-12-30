import { formatDay } from '#shared/format'
import { t } from '#shared/i18n'
import { ActingIcon, Icon } from '#shared/ui'

import { SKILL_TITLE_ID } from '../hooks/use-skill-focus'
import type { describeFoot } from '../library.service'
import type { LibrarySkill, LockReason } from '../library.types'
import { FavoriteButton } from './favorite-button'
import { LockedAsks } from './locked-asks'
import { SkillAsks } from './skill-asks'
import { SkillStory } from './skill-story'

/** Keeps the drawing on the line of the last word of the name. */
const NO_BREAK = '\u00A0'

type SkillProps = {
  skill: LibrarySkill
}

type SkillHeaderProps = SkillProps & {
  isFavorite: boolean
}

/** The name where every page has its own, with the drawing after it, as in the other titles. */
const SkillHeader = ({ skill, isFavorite }: SkillHeaderProps) => {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 xl:col-span-3">
      <div>
        <h2
          id={SKILL_TITLE_ID}
          tabIndex={-1}
          data-landing=""
          className="text-page"
        >
          {skill.title}
          {NO_BREAK}

          <span
            key={skill.name}
            className="ml-[0.05em] inline-block align-[-0.08em] text-accent"
          >
            <ActingIcon
              icon={skill.icon}
              isPlaying
              className="size-title-object"
            />
          </span>
        </h2>

        <p className="mt-1.5 text-lead text-pretty text-muted">{skill.use}</p>
      </div>

      <FavoriteButton
        name={skill.name}
        isFavorite={isFavorite}
      />
    </header>
  )
}

const SkillNews = ({ skill }: SkillProps) => {
  if (skill.news === null) return null

  const { date, title, text } = skill.news

  return (
    <section className="px-6 pt-6 max-xl:px-0 xl:col-span-2">
      <h3 className="mb-1.5 flex justify-between gap-4 font-semibold">
        {t('library.news')}

        <span className="text-note font-normal text-muted">{formatDay(date, 'month')}</span>
      </h3>

      <p className="text-muted">
        <b className="font-medium text-text">{t('library.newsTitle', { title })}</b> {text}
      </p>
    </section>
  )
}

type SkillPanelProps = SkillHeaderProps & {
  /** Null when the skill is open. */
  lock: LockReason | null
  foot: ReturnType<typeof describeFoot>
}

/** One skill: what it fixes, how to ask for it, what it does and what is new. */
export const SkillPanel = ({ skill, isFavorite, lock, foot }: SkillPanelProps) => {
  return (
    <article className="grid gap-3 px-gutter pb-16 lg:px-7 xl:grid-cols-3">
      <SkillHeader
        skill={skill}
        isFavorite={isFavorite}
      />

      <div className="tile mt-4 p-6 lg:mt-6 xl:col-span-2">
        {lock === null ? <SkillAsks asks={skill.asks} /> : <LockedAsks lock={lock} />}
      </div>

      <SkillStory
        key={skill.name}
        skill={skill}
      />

      <SkillNews skill={skill} />

      <p className="flex items-center gap-3 px-6 pt-6 text-note text-muted max-xl:px-0 xl:col-span-3">
        <Icon
          name={foot.icon}
          className="size-5 shrink-0"
        />

        {foot.text}
      </p>
    </article>
  )
}
