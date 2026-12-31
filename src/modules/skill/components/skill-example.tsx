import { useState } from 'react'

import { t } from '#shared/i18n'
import { Logo } from '#shared/ui'

import type { SkillView } from '../skill.types'
import { ExamplePicture } from './example-picture'
import { ExampleStage } from './example-stage'
import { SkillSwitcher } from './skill-switcher'

type SkillExampleProps = {
  skills: readonly SkillView[]
  skill: SkillView
  onChange: (name: string) => void
}

type SidesProps = {
  skill: SkillView
  isAfter: boolean
}

// The picture is as wide as the page.
const SIZES = '(min-width: 68rem) 68rem, 100vw'

const SIDE_BUTTON =
  'flex items-center justify-center gap-2 rounded-pill px-5 whitespace-nowrap text-muted transition-colors duration-150 hover:text-text aria-pressed:bg-accent-tint aria-pressed:text-text max-md:flex-1 max-md:px-3'

/** Both sides on top of each other: the one after fades over the one before. */
const Sides = ({ skill, isAfter }: SidesProps) => {
  return (
    <>
      <ExamplePicture
        side={skill.before}
        label={t('skill.exampleSide', { title: skill.title, side: skill.labels.before })}
        sizes={SIZES}
        isCovered={isAfter}
      />

      <ExamplePicture
        side={skill.after}
        label={t('skill.exampleSide', { title: skill.title, side: skill.labels.after })}
        sizes={SIZES}
        isCovered={!isAfter}
        className={`transition-opacity duration-250 ${isAfter ? '' : 'opacity-0'}`}
      />
    </>
  )
}

/** Which side to show. */
const SideButtons = ({
  skill,
  isAfter,
  onChange,
}: SidesProps & { onChange: (isAfter: boolean) => void }) => {
  return (
    <fieldset
      aria-label={t('skill.sides')}
      className="max-md:w-full"
    >
      <div className="flex min-h-13 flex-wrap items-stretch gap-1 rounded-pill bg-lift p-1.5">
        <button
          type="button"
          aria-pressed={!isAfter}
          onClick={() => onChange(false)}
          className={SIDE_BUTTON}
        >
          {skill.labels.before}
        </button>

        <button
          type="button"
          aria-pressed={isAfter}
          onClick={() => onChange(true)}
          className={SIDE_BUTTON}
        >
          <Logo className="size-4 shrink-0" />

          {skill.labels.after}
        </button>
      </div>
    </fieldset>
  )
}

/** The example of a skill: it opens on what the skill delivers, and two buttons change the side. */
export const SkillExample = ({ skills, skill, onChange }: SkillExampleProps) => {
  const [isAfter, setIsAfter] = useState(true)

  const height = skill.after.kind === 'code' ? 'h-80 md:h-96' : 'aspect-video'

  return (
    <section
      aria-label={t('skill.stage')}
      className="page"
    >
      <div className="mb-4 flex items-center justify-between gap-3 max-md:flex-col-reverse">
        <SideButtons
          skill={skill}
          isAfter={isAfter}
          onChange={setIsAfter}
        />

        <SkillSwitcher
          skills={skills}
          skill={skill}
          sizes={SIZES}
          onChange={onChange}
        />
      </div>

      <div className={`lit-edge relative overflow-hidden rounded-panel ${height}`}>
        <ExampleStage
          skills={skills}
          skill={skill}
        >
          {(item) => (
            <Sides
              skill={item}
              isAfter={isAfter}
            />
          )}
        </ExampleStage>
      </div>

      <p
        key={skill.name}
        className="mx-auto mt-10 max-w-form-wide animate-settle text-center text-title text-balance"
      >
        {skill.result}
      </p>
    </section>
  )
}
