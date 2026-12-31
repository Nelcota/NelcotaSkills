import { useRef } from 'react'

import { type SkillView, WORKS_WITH } from '#modules/skill'
import { SitePage } from '#shared/layout'

import { useTurn } from '../hooks/use-turn'
import { HomeHero } from './home-hero'
import { HomeLights } from './home-lights'
import { HomeRepair } from './home-repair'
import { HomeTalk } from './home-talk'
import { LastCall } from './last-call'
import { Price } from './price'
import { Questions } from './questions'
import { SkillsSection } from './skills-section'
import { WorksWith } from './works-with'

/** How long each assistant stays in the title. */
const TURN_MS = 4200

type HomePageProps = {
  skills: readonly SkillView[]
}

/** The front door: what the skills do, their examples, the price and the usual questions. */
export const HomePage = ({ skills }: HomePageProps) => {
  const logo = useRef<HTMLSpanElement>(null)
  const assistant = useTurn(logo, WORKS_WITH.length, TURN_MS)

  return (
    <SitePage
      skills={skills}
      backdrop={<HomeLights assistant={assistant.now} />}
    >
      <HomeHero
        logo={logo}
        assistant={assistant}
      />

      <HomeTalk />

      <HomeRepair />

      <SkillsSection skills={skills} />

      <WorksWith />

      <Price />

      <Questions />

      <LastCall />
    </SitePage>
  )
}
