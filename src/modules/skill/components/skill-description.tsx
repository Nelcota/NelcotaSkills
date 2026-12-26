import { useState } from 'react'

import { t } from '#shared/i18n'

/** Descriptions longer than this start folded to two lines. */
const LONG_DESCRIPTION = 220

type SkillDescriptionProps = {
  text: string
}

/** The frontmatter description. It is written for the agent, so long ones fold until asked. */
export const SkillDescription = ({ text }: SkillDescriptionProps) => {
  const [isOpen, setIsOpen] = useState(false)

  const isLong = text.length > LONG_DESCRIPTION
  const clamp = isLong && !isOpen ? 'line-clamp-2' : ''

  return (
    <div>
      <p
        id="skill-description"
        className={`text-body text-pretty text-text-muted ${clamp}`}
      >
        {text}
      </p>

      {isLong && (
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls="skill-description"
          onClick={() => setIsOpen(!isOpen)}
          className="min-h-11 text-label text-mint underline-offset-4 hover:underline"
        >
          {t(isOpen ? 'skill.descriptionLess' : 'skill.descriptionMore')}
        </button>
      )}
    </div>
  )
}
