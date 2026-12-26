import type { ReactNode } from 'react'
import { useInView } from 'react-intersection-observer'

import { FaqSection, InviteSection } from '#modules/install'
import { formatSize } from '#shared/format'
import { t } from '#shared/i18n'

import { hasReached, skillTotals } from '../skill.service'
import type { SkillDetail } from '../skill.types'
import { InstallBar } from './install-bar'
import { InstallSteps } from './install-steps'
import { RelatedSkills } from './related-skills'
import { Instructions, SkillDetails } from './skill-details'
import { SkillHeader } from './skill-header'

type SkillPageProps = {
  skill: SkillDetail
  /** The before and after section, when the skill has one. */
  showcase?: ReactNode
}

/**
 * Ordered by what a newcomer asks: what does it do, does it really work, how do I install it and
 * what do I get, what if I still have doubts, what else is there.
 */
export const SkillPage = ({ skill, showcase }: SkillPageProps) => {
  // Counted as on screen until the first report says otherwise, so the bar never flashes in.
  const top = useInView({ initialInView: true })
  const install = useInView({ initialInView: true })
  const invite = useInView({ initialInView: true })
  // The end of the content: past it the footer shows, and the bar would cover its text.
  const end = useInView()

  const isBarVisible = !top.inView && !install.inView && !invite.inView && !hasReached(end)

  return (
    <article>
      <SkillHeader
        skill={skill}
        actionsRef={top.ref}
      />

      {showcase}

      <div
        ref={install.ref}
        className="pt-section"
      >
        <div className="tray mt-12 grid grid-cols-1 gap-x-6 lg:mt-section lg:grid-cols-2 lg:gap-y-6">
          <InstallSteps
            name={skill.name}
            size={formatSize(skill.totalSize)}
          />

          <SkillDetails
            skill={skill}
            hasShowcase={Boolean(showcase)}
          />

          <Instructions html={skill.html} />
        </div>
      </div>

      <FaqSection />

      <RelatedSkills skills={skill.related} />

      <InviteSection
        title={t('skill.inviteTitle')}
        name={skill.name}
        inviteRef={invite.ref}
      />

      <div
        ref={end.ref}
        aria-hidden="true"
      />

      <InstallBar
        name={skill.name}
        totals={skillTotals(skill)}
        isVisible={isBarVisible}
      />
    </article>
  )
}
