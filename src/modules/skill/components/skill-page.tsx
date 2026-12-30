import { useNavigate } from '@tanstack/react-router'

import { SitePage } from '#shared/layout'

import type { SkillView } from '../skill.types'
import { NextSkill } from './next-skill'
import { SkillChanges } from './skill-changes'
import { SkillExample } from './skill-example'
import { SkillHero } from './skill-hero'
import { SkillLessons } from './skill-lessons'
import { SkillOffer } from './skill-offer'

type SkillPageProps = {
  skills: readonly SkillView[]
  /** The technical name in the address. */
  name: string
}

/** A skill, in the order that convinces: the promise, the proof, how to use it, then the price. */
export const SkillPage = ({ skills, name }: SkillPageProps) => {
  const navigate = useNavigate()

  const skill = skills.find((item) => item.name === name)

  if (skill === undefined) return null

  const open = (next: string) =>
    navigate({ to: '/skills/$name', params: { name: next }, resetScroll: false })

  return (
    <SitePage
      skills={skills}
      isLit
    >
      <SkillHero skill={skill} />

      <div className="grid gap-22 pt-16 pb-24 lg:gap-32 lg:pt-20 lg:pb-32">
        <div>
          <SkillExample
            skills={skills}
            skill={skill}
            onChange={(next) => void open(next)}
          />

          <SkillChanges
            key={skill.name}
            skill={skill}
          />
        </div>

        <SkillLessons skill={skill} />

        <SkillOffer
          skill={skill}
          skills={skills}
        />

        <NextSkill
          skills={skills}
          name={skill.name}
        />
      </div>
    </SitePage>
  )
}
