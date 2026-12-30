import { useState } from 'react'

import type { SkillView } from '#modules/skill'
import { t } from '#shared/i18n'
import { isScene, SCENES } from '#shared/illustration'
import { Icon } from '#shared/ui'

import { useRibbon } from '../hooks/use-ribbon'
import { HomeTitle } from './home-title'
import { SkillCompare } from './skill-compare'
import { SkillRibbon } from './skill-ribbon'
import { TitleObject } from './title-object'

type SkillsSectionProps = {
  skills: readonly SkillView[]
}

/** The second one opens the page: what it puts right is seen at a glance. */
const START = 1

type ArrowProps = {
  icon: 'chevron' | 'left'
  label: string
  onClick: () => void
}

const Arrow = ({ icon, label, onClick }: ArrowProps) => {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="grid size-11 shrink-0 place-items-center rounded-pill bg-raised hover:bg-selected"
    >
      <Icon
        name={icon}
        className="size-5"
      />
    </button>
  )
}

/** Every skill of the pack: the mistake each one cares for, and its before and after. */
export const SkillsSection = ({ skills }: SkillsSectionProps) => {
  const [chosen, setChosen] = useState(() => Math.min(START, skills.length - 1))
  const ribbon = useRibbon({ count: skills.length, start: chosen, onChoose: setChosen })

  const skill = skills[chosen]

  if (skill === undefined) return null

  return (
    <section
      id="skills"
      aria-labelledby="skills-title"
      className="overflow-x-clip pt-24 pb-2 lg:pt-32"
    >
      <div className="page">
        <HomeTitle id="skills-title">
          {t('home.skillsStart', { count: skills.length })} <TitleObject kind="boxes" />{' '}
          {t('home.skillsEnd')}
        </HomeTitle>
      </div>

      <div className="mt-8">
        <SkillRibbon
          skills={skills}
          ribbon={ribbon}
        />
      </div>

      <div className="page mt-2 flex items-center justify-center gap-4 md:gap-8">
        <Arrow
          icon="left"
          label={t('home.skillBefore')}
          onClick={() => ribbon.step(-1)}
        />

        <p
          aria-live="polite"
          className="home-say grid min-h-[2.4em] max-w-form-wide flex-1 place-items-center text-center text-balance"
        >
          {isScene(skill.name) ? t(SCENES[skill.name].mistake) : skill.title}
        </p>

        <Arrow
          icon="chevron"
          label={t('home.skillAfter')}
          onClick={() => ribbon.step(1)}
        />
      </div>

      <SkillCompare skill={skill} />
    </section>
  )
}
