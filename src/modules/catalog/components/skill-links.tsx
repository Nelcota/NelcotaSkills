import { Link } from '@tanstack/react-router'

import type { SkillSummary } from '../catalog.types'

type SkillLinksProps = {
  skills: readonly SkillSummary[]
}

/**
 * A link to every skill, never on screen: the dock only brings a skill to the card. The build finds
 * the skill pages by following these links, and so do search engines.
 */
export const SkillLinks = ({ skills }: SkillLinksProps) => {
  return (
    <ul hidden>
      {skills.map(({ name }) => (
        <li key={name}>
          <Link
            to="/skills/$name"
            params={{ name }}
          >
            {name}
          </Link>
        </li>
      ))}
    </ul>
  )
}
