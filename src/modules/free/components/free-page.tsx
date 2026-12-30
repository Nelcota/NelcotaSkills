import type { SkillView } from '#modules/skill'
import { useIsHydrated } from '#shared/backend'
import { t } from '#shared/i18n'
import { LitTop, SiteFooter, VisitorHeader } from '#shared/layout'

import { listFreeSkills } from '../free.service'
import { FreeOffer } from './free-offer'
import { InstallSteps } from './install-steps'
import { SendToComputer } from './send-to-computer'
import { SkillChoice } from './skill-choice'
import { Trouble } from './trouble'

type FreePageProps = {
  skills: readonly SkillView[]
  /** The skill the address asks for, or null for the first one. */
  asked: string | null
  onChoose: (name: string) => void
}

/** Installing one of the free skills, with nothing to sign up for. */
export const FreePage = ({ skills, asked, onChoose }: FreePageProps) => {
  // The prerendered page cannot know the address's search, so it always shows the first skill.
  const isHydrated = useIsHydrated()

  const freeSkills = listFreeSkills(skills)
  const skill = freeSkills.find(({ name }) => isHydrated && name === asked) ?? freeSkills[0]

  if (skill === undefined) return null

  return (
    <div className="relative isolate overflow-x-clip">
      <LitTop />

      <VisitorHeader />

      <main
        id="content"
        className="page pt-14 pb-24 lg:pt-20 lg:pb-32"
      >
        <header className="mb-10 text-center lg:mb-14">
          <h1 className="text-hero text-balance">{t('free.title')}</h1>

          <p className="mt-5 text-lead text-info">{t('free.lead')}</p>
        </header>

        <div className="grid gap-3">
          <SkillChoice
            skills={freeSkills}
            chosen={skill.name}
            onChoose={onChoose}
          />

          <SendToComputer key={skill.name} />

          <InstallSteps
            key={`${skill.name}-steps`}
            skill={skill}
          />

          <Trouble />
        </div>

        <div className="mt-20 lg:mt-28">
          <FreeOffer skills={skills} />
        </div>
      </main>

      <SiteFooter />
    </div>
  )
}
