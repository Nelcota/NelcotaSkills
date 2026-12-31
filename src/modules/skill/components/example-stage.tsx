import type { ReactNode } from 'react'

import { useSlide } from '../hooks/use-slide'
import type { SkillView } from '../skill.types'

type ExampleStageProps = {
  skills: readonly SkillView[]
  /** The skill on the stage. A new one slides in and takes the place of the last. */
  skill: SkillView
  children: (skill: SkillView) => ReactNode
}

/** Where the examples come and go. It fills the box around it. */
export const ExampleStage = ({ skills, skill, children }: ExampleStageProps) => {
  const names = skills.map(({ name }) => name)

  const { leaving, direction, settle } = useSlide(names, skill.name)

  const shown = skills.filter(({ name }) => name === skill.name || name === leaving)
  const side = direction === 1 ? '[--slide:1]' : '[--slide:-1]'

  return (
    <div className={`absolute inset-0 overflow-hidden bg-cream ${side}`}>
      {shown.map((item) => {
        const isLeaving = item.name !== skill.name
        const entrance = leaving === null ? '' : 'animate-slide-in'

        return (
          <div
            key={item.name}
            inert={isLeaving}
            aria-hidden={isLeaving}
            onAnimationEnd={isLeaving ? settle : undefined}
            className={`absolute inset-0 ${isLeaving ? 'z-1 animate-slide-out' : entrance}`}
          >
            {children(item)}
          </div>
        )
      })}
    </div>
  )
}
