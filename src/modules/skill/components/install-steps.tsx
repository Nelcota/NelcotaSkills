import type { ReactNode } from 'react'

import { installCommand } from '#contract'
import { AGENTS, type Agent, InstallCommand } from '#modules/install'
import { t } from '#shared/i18n'
import { BrandMark, NotchHeading } from '#shared/ui'

type StepProps = {
  title: string
  body: string
  children?: ReactNode
}

const Step = ({ title, body, children }: StepProps) => {
  return (
    <li className="border-t border-line py-6.5 first:border-t-0">
      <h3 className="text-headline text-text">{title}</h3>

      <p className="mt-1 max-w-130 text-body text-text-muted">{body}</p>

      {children}
    </li>
  )
}

type PlaceProps = {
  agent: Agent
}

/** Where the command puts the skill for one agent, inside the project. */
const Place = ({ agent }: PlaceProps) => {
  return (
    <li className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 rounded-row bg-surface px-3.5 py-2 text-label">
      <span className="flex items-center gap-2.5 text-text">
        <BrandMark
          logo={agent.logo}
          className="size-4.5"
        />

        {t(agent.label)}
      </span>

      <code className="font-mono text-note text-mint">{t(agent.folder)}</code>
    </li>
  )
}

type InstallStepsProps = {
  name: string
  size: string
}

/** The steps in order. Every agent's folder is listed at once, so nothing needs a choice. */
export const InstallSteps = ({ name, size }: InstallStepsProps) => {
  return (
    <section
      id="instalar"
      aria-labelledby="install-title"
      className="relative flex min-w-0 scroll-mt-16 flex-col"
    >
      <NotchHeading
        id="install-title"
        title={t('skill.installSectionTitle')}
        className="mb-2.5 lg:mb-6"
      />

      <ol className="grow rounded-card border border-border bg-card px-5.5 py-2 lg:px-10 lg:py-3">
        <Step
          title={t('skill.step1Title')}
          body={t('skill.step1Body', { size, name })}
        >
          <div className="mt-4">
            <InstallCommand command={installCommand(name)} />
          </div>
        </Step>

        <Step
          title={t('skill.step2Title')}
          body={t('skill.step2Body')}
        >
          <ul className="mt-4 flex flex-col gap-1.5">
            {AGENTS.map((agent) => (
              <Place
                key={agent.id}
                agent={agent}
              />
            ))}
          </ul>

          <p className="mt-3 text-label text-text-muted">{t('skill.step2Node')}</p>
        </Step>

        <Step
          title={t('skill.step3Title')}
          body={t('skill.step3Body')}
        />
      </ol>
    </section>
  )
}
