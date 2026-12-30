import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

import type { SkillView } from '../skill.types'
import { SkillAsks } from './skill-asks'

type SkillLessonsProps = {
  skill: SkillView
}

/** What the skill does by itself, and what the person says to call it. */
export const SkillLessons = ({ skill }: SkillLessonsProps) => {
  return (
    <div className="page grid gap-14 lg:grid-cols-2 lg:gap-20">
      <section>
        <h2 className="text-heading">{t('skill.does')}</h2>

        <ul className="mt-6 grid gap-4 text-lead text-muted">
          {skill.does.map(({ verb, text }) => (
            <li
              key={verb}
              className="flex gap-3.5"
            >
              <span className="flex h-lh items-center">
                <Icon
                  name="check"
                  className="size-5 shrink-0 text-accent"
                />
              </span>

              <span>
                <b className="font-semibold text-text">{verb}</b> {text}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <SkillAsks
        key={skill.name}
        asks={skill.asks}
      />
    </div>
  )
}
