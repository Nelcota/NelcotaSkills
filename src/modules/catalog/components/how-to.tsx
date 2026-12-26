import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import { installCommand } from '#contract'
import { CopyButton } from '#modules/install'
import { t } from '#shared/i18n'
import { sectionLink } from '#shared/router'
import { SectionHeading } from '#shared/ui'

import type { InstallStory, SkillSummary } from '../catalog.types'
import { AskArt, CommandArt, PickArt } from './how-to-arts'

type HowToProps = {
  skills: readonly SkillSummary[]
  /** The skill the steps are told with, or null with an empty catalog. */
  story: InstallStory | null
}

type StepProps = {
  title: string
  body: string
  children: ReactNode
}

/** One step: the words on top, and under them what it looks like, for the eyes only. */
const Step = ({ title, body, children }: StepProps) => {
  return (
    <li className="flex min-h-120 flex-col overflow-hidden rounded-card border border-border bg-card lg:min-h-140">
      <div className="px-6.5 pt-7 lg:px-10 lg:pt-11">
        <h3 className="text-headline text-text">{title}</h3>

        <p className="text-body text-text-muted">{body}</p>
      </div>

      <div
        aria-hidden="true"
        className="relative mt-8 grow"
      >
        {children}
      </div>
    </li>
  )
}

const Actions = ({ name }: { name: string }) => {
  return (
    <div className="mt-8.5 flex flex-wrap justify-center gap-x-4.5 gap-y-3 px-5">
      <CopyButton
        command={installCommand(name)}
        hasBrands
      />

      <Link
        {...sectionLink('skills')}
        className="button press button-quiet"
      >
        {t('howTo.pickSkill')}
      </Link>
    </div>
  )
}

/** The three steps, all told with the same skill: picked, installed and answering a request. */
export const HowTo = ({ skills, story }: HowToProps) => {
  if (story === null) return null

  return (
    <section
      id="como-usar"
      aria-labelledby="how-to-title"
      className="pt-section"
    >
      <SectionHeading
        id="how-to-title"
        title={t('howTo.title')}
        hint={t('howTo.hint')}
      />

      <Actions name={story.name} />

      <ol className="tray mt-18 grid gap-2.5 lg:mt-32 lg:grid-cols-3 lg:gap-6">
        <Step
          title={t('howTo.step1Title')}
          body={t('howTo.step1Body')}
        >
          <PickArt
            skills={skills}
            picked={story.name}
          />
        </Step>

        <Step
          title={t('howTo.step2Title')}
          body={t('howTo.step2Body')}
        >
          <CommandArt name={story.name} />
        </Step>

        <Step
          title={t('howTo.step3Title')}
          body={t('howTo.step3Body')}
        >
          <AskArt story={story} />
        </Step>
      </ol>
    </section>
  )
}
