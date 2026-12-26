import { Link } from '@tanstack/react-router'
import type { RefCallback } from 'react'

import { installCommand } from '#contract'
import { CopyButton } from '#modules/install'
import { t } from '#shared/i18n'
import { sectionLink } from '#shared/router'
import { Icon } from '#shared/ui'

import type { SkillDetail } from '../skill.types'
import { SkillDescription } from './skill-description'
import { SkillProof } from './skill-proof'

type SkillHeaderProps = {
  skill: SkillDetail
  /** Watches the install button, so a bar can take over once it scrolls away. */
  actionsRef: RefCallback<HTMLDivElement>
}

type SummaryProps = {
  skill: SkillDetail
}

/** The skill's own plain line when it has one, else its description, which folds when long. */
const Summary = ({ skill }: SummaryProps) => {
  if (skill.summary === null) return <SkillDescription text={skill.description} />

  return (
    <p className="text-headline font-normal text-pretty text-text-muted">{skill.summary}</p>
  )
}

/** The way back to the catalog, on the tag that hangs from the bar. */
const BackFlag = ({ skill }: SummaryProps) => {
  return (
    <Link
      {...sectionLink('skills')}
      className="flag text-label font-medium"
    >
      <Icon
        name="previous"
        className="size-4 shrink-0"
      />

      <span className="max-sm:sr-only">{t('skill.allSkills')}</span>

      <span
        aria-hidden="true"
        className="size-1 rounded-pill bg-current max-sm:hidden"
      />

      {/* The name in the catalog's list morphs into this one, so it stays out of the rise below. */}
      <span
        style={{ viewTransitionName: `skill-${skill.name}` }}
        className="truncate"
      >
        {skill.name}
      </span>
    </Link>
  )
}

/** What the skill does in plain words, its command one click away, and beside them the proof. */
export const SkillHeader = ({ skill, actionsRef }: SkillHeaderProps) => {
  return (
    <header className="border-b border-border">
      <div className="relative mx-auto grid max-w-page grid-cols-1 items-center px-gutter pt-28 pb-14 lg:pt-32 lg:pb-20 xl:min-h-176 xl:grid-cols-[minmax(0,1fr)_minmax(0,33.25rem)]">
        <BackFlag skill={skill} />

        <div className="flex animate-rise flex-col gap-6 lg:max-w-180 xl:max-w-120">
          <h1 className="text-title text-balance wrap-break-word text-text">
            {skill.headline ?? t('skill.headline')}
          </h1>

          <Summary skill={skill} />

          <div
            ref={actionsRef}
            className="mt-3 flex flex-wrap gap-x-4.5 gap-y-3"
          >
            <CopyButton command={installCommand(skill.name)} />

            <a
              href="#instalar"
              className="button press button-quiet"
            >
              {t('skill.installLink')}

              <Icon
                name="external"
                className="size-4"
              />
            </a>
          </div>
        </div>

        <SkillProof skill={skill} />
      </div>
    </header>
  )
}
