import { t } from '#shared/i18n'
import { SkillScene, useScene } from '#shared/illustration'

import type { LibrarySkill } from '../library.types'

type StepsProps = {
  does: LibrarySkill['does']
  /** The step the scene is in. */
  step: number
}

/** What the skill does by itself. Each step lights up while the scene goes through it. */
const Steps = ({ does, step }: StepsProps) => {
  return (
    <section className="pt-6 xl:col-span-3">
      <h3 className="mb-5 px-6 text-subheading max-xl:px-0">{t('library.does')}</h3>

      <ol className="grid gap-x-3 gap-y-6 xl:grid-cols-3">
        {does.map(({ verb, text }, index) => (
          <li
            key={verb}
            className="px-6 text-pretty text-muted max-xl:px-0"
          >
            <span
              aria-hidden="true"
              data-lit={index <= step}
              className="step-track"
            />
            <b
              className={`block text-lead font-medium transition-colors duration-300 ${index === step ? 'text-accent' : 'text-text'}`}
            >
              {verb}
            </b>{' '}
            {text}
          </li>
        ))}
      </ol>
    </section>
  )
}

type SkillStoryProps = {
  skill: LibrarySkill
}

/** The mistake being put right, and the steps that do it, told at the same pace. */
export const SkillStory = ({ skill }: SkillStoryProps) => {
  const { place, step, isBroken, play, hover } = useScene()

  return (
    <>
      <SkillScene
        name={skill.name}
        labels={skill.labels}
        result={skill.result}
        isBroken={isBroken}
        place={place}
        onPlay={play}
        onHover={hover}
        className="lg:mt-6"
      />

      <Steps
        does={skill.does}
        step={step}
      />
    </>
  )
}
