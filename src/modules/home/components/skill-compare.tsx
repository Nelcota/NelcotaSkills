import { Link } from '@tanstack/react-router'
import { useRef } from 'react'

import { ExamplePicture, type SkillView } from '#modules/skill'
import { t } from '#shared/i18n'
import { useArrival } from '#shared/motion'

import { useCompare } from '../hooks/use-compare'
import { useGlide } from '../hooks/use-glide'
import { CompareHandle } from './compare-handle'

type SkillCompareProps = {
  skill: SkillView
}

// A phone shows a square cut of the picture, which is drawn wider than the screen.
const SIZES = '(min-width: 56rem) 54rem, (min-width: 38rem) 100vw, 178vw'

/** Where in the width each picture shows what was put right, for the square cut of a phone. */
const FOCUS: Readonly<Record<string, string>> = {
  'nelcota-contrast': '20% 0',
  'nelcota-sidebar': '0 0',
  'nelcota-back': '35% 0',
  'nelcota-focus': '65% 0',
  'nelcota-forms': '30% 0',
  'nelcota-chaos': '0 0',
  'nelcota-lists': '0 0',
}

/** The two pictures one over the other, and the handle that uncovers the one after. */
const Pictures = ({ skill }: SkillCompareProps) => {
  const frame = useRef<HTMLDivElement>(null)
  const { position, setPosition, handle, stage, onKeyDown, isTouched } = useCompare()
  const stopGlide = useGlide(skill.name, setPosition)

  // The first time, it is the scroll that passes the correction over the picture.
  useArrival(frame, {
    from: 0.08,
    length: 0.72,
    onProgress: (progress) => {
      if (!isTouched.current) setPosition(62 * progress)
    },
  })

  const objectPosition = FOCUS[skill.name] ?? '50% 0'

  return (
    <div
      ref={frame}
      {...stage}
      onPointerDown={(event) => {
        stopGlide()
        stage.onPointerDown(event)
      }}
      className="relative mx-auto aspect-square max-w-form-wide cursor-ew-resize touch-pan-y overflow-hidden rounded-panel bg-panel select-none sm:aspect-1500/844"
    >
      <ExamplePicture
        side={skill.before}
        label={t('skill.exampleSide', { title: skill.title, side: skill.labels.before })}
        sizes={SIZES}
        style={{ objectPosition }}
      />

      <ExamplePicture
        side={skill.after}
        label={t('skill.exampleSide', { title: skill.title, side: skill.labels.after })}
        sizes={SIZES}
        style={{ objectPosition, clipPath: `inset(0 ${100 - position}% 0 0)` }}
      />

      <CompareHandle
        position={position}
        labels={skill.labels}
        handle={handle}
        onChange={(next) => {
          stopGlide()
          setPosition(next)
        }}
        onKeyDown={onKeyDown}
      />
    </div>
  )
}

/** Code is read, not dragged: one side above the other. */
const Sheets = ({ skill }: SkillCompareProps) => {
  const sides = [
    { side: skill.before, label: skill.labels.before },
    { side: skill.after, label: skill.labels.after },
  ]

  return (
    <div className="home-sheets mx-auto grid max-w-form-wide gap-0.5 overflow-hidden rounded-panel">
      {sides.map(({ side, label }) => (
        <div
          key={label}
          className="bg-panel pt-5"
        >
          <p className="px-6 text-muted">{label}</p>

          <div className="relative h-64">
            <ExamplePicture
              side={side}
              label={t('skill.exampleSide', { title: skill.title, side: label })}
              sizes={SIZES}
            />
          </div>
        </div>
      ))}
    </div>
  )
}

/** The example of the chosen skill, what was measured in it and the way to its page. */
export const SkillCompare = ({ skill }: SkillCompareProps) => {
  return (
    <figure className="page mt-6">
      {skill.after.kind === 'code' ? <Sheets skill={skill} /> : <Pictures skill={skill} />}

      <figcaption className="mt-7 grid justify-items-center gap-5 text-center">
        <span
          key={skill.name}
          aria-live="polite"
          className="animate-settle text-subheading"
        >
          {skill.result}
        </span>

        <Link
          to="/skills/$name"
          params={{ name: skill.name }}
          className="button button-small px-5 button-outline"
        >
          {t('home.seeSkill')}
        </Link>
      </figcaption>
    </figure>
  )
}
