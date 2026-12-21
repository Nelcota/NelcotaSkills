import type { ReactNode } from 'react'

import { installCommand } from '#contract'
import { AGENTS, type Agent, InstallCommand } from '#modules/install'
import { t } from '#shared/i18n'
import { SectionHeading } from '#shared/ui'

type StepProps = {
  number: number
  title: string
  body: string
  children?: ReactNode
}

const Step = ({ number, title, body, children }: StepProps) => {
  return (
    <li className="flex min-w-0 flex-col gap-3 rounded-card border border-line bg-surface p-6">
      <span className="font-mono text-subtitle text-mint">{number}</span>

      <h3 className="text-headline text-text">{title}</h3>

      <p className="text-body text-text-muted">{body}</p>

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
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-field bg-card px-3 py-2.5 text-label">
      <span className="flex items-center gap-2.5 whitespace-nowrap text-text">
        <img
          src={agent.logo}
          alt=""
          loading="lazy"
          width={16}
          height={16}
          className="size-4"
        />

        <span className="text-trim">{t(agent.label)}</span>
      </span>

      <code className="font-mono text-mint">{t(agent.folder)}</code>
    </li>
  )
}

type InstallStepsProps = {
  name: string
  size: string
}

/** Three cards, one per step. Every agent's folder is listed at once, so nothing needs a choice. */
export const InstallSteps = ({ name, size }: InstallStepsProps) => {
  return (
    <section
      id="instalar"
      aria-labelledby="install-title"
      className="flex scroll-mt-6 flex-col gap-12"
    >
      <SectionHeading
        id="install-title"
        title={t('skill.installSectionTitle')}
        hint={t('skill.installSectionHint')}
      />

      <ol className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Step
          number={1}
          title={t('skill.step1Title')}
          body={t('skill.step1Body', { size, name })}
        >
          <div className="mt-1">
            <InstallCommand command={installCommand(name)} />
          </div>
        </Step>

        <Step
          number={2}
          title={t('skill.step2Title')}
          body={t('skill.step2Body')}
        >
          <ul className="flex flex-col gap-1.5">
            {AGENTS.map((agent) => (
              <Place
                key={agent.id}
                agent={agent}
              />
            ))}
          </ul>

          <p className="text-note text-text-muted">{t('skill.step2Node')}</p>
        </Step>

        <Step
          number={3}
          title={t('skill.step3Title')}
          body={t('skill.step3Body')}
        />
      </ol>
    </section>
  )
}
