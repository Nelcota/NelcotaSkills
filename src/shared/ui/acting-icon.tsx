import type { SkillIcon } from '#contract'

import { Icon } from './icon'

type ActingIconProps = {
  icon: SkillIcon | null
  /** Plays by itself when it appears, instead of waiting for the pointer over its `group`. */
  isPlaying?: boolean
  className?: string
}

/** The icon of a skill, which acts out once what the skill solves: the crooked one lines up. */
export const ActingIcon = ({ icon, isPlaying = false, className = '' }: ActingIconProps) => {
  const name = icon ?? 'document'

  return (
    <span
      data-act={name}
      data-playing={isPlaying}
      className="grid shrink-0 place-items-center"
    >
      <Icon
        name={name}
        className={className}
      />
    </span>
  )
}

type ActingObjectProps = {
  name: 'bell' | 'star'
}

/** The object in the title of a page, which acts once when the page opens. */
export const ActingObject = ({ name }: ActingObjectProps) => {
  return (
    <span
      data-act={name}
      data-playing="true"
      className="grid place-items-center"
    >
      <Icon
        name={name}
        className={`size-title-object text-accent ${name === 'star' ? 'fill-current' : ''}`}
      />
    </span>
  )
}
