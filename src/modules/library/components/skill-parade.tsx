import { useEffect, useState } from 'react'

import { ActingIcon, isCalm } from '#shared/ui'

import type { LibrarySkill } from '../library.types'

const TURN_MS = 2600

type SkillParadeProps = {
  skills: readonly LibrarySkill[]
}

/** Every skill in turn, each acting out what it solves, in the place of a letter of the title. */
export const SkillParade = ({ skills }: SkillParadeProps) => {
  const [turn, setTurn] = useState(0)

  useEffect(() => {
    if (isCalm()) return

    const timer = setInterval(() => setTurn((current) => current + 1), TURN_MS)

    return () => clearInterval(timer)
  }, [])

  const skill = skills[turn % skills.length]

  if (skill === undefined) return null

  return (
    <ActingIcon
      key={skill.name}
      icon={skill.icon}
      isPlaying
      className="size-title-object"
    />
  )
}
