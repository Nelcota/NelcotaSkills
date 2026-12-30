import { use } from 'react'

import { t } from '#shared/i18n'
import { BrandLogo } from '#shared/ui'

import { CONNECTABLE } from '../connect.service'
import { InsideAccount } from '../hooks/inside-account'
import type { Connect } from '../hooks/use-connect'
import { AgentParade } from './agent-parade'
import { CommandTabs } from './command-tabs'
import { ConnectHeading } from './connect-heading'
import { ConnectStatus } from './connect-status'
import { ConnectSteps } from './connect-steps'
import { SendCommand } from './send-command'

type CommandStepProps = {
  connect: Connect
  email: string
}

const WorksWith = () => {
  const isInside = use(InsideAccount)

  return (
    <ul
      aria-label={t('connect.worksWith')}
      className={`flex flex-wrap gap-x-4.5 gap-y-2 text-note text-muted ${isInside ? '' : 'justify-center'}`}
    >
      {Object.values(CONNECTABLE).map(({ name, logo }) => (
        <li
          key={name}
          className="flex items-center gap-2"
        >
          <BrandLogo
            logo={logo}
            className="size-5"
          />

          {name}
        </li>
      ))}
    </ul>
  )
}

/** The first step: one command connects every assistant of the computer. */
export const CommandStep = ({ connect, email }: CommandStepProps) => {
  const isInside = use(InsideAccount)

  return (
    <div className="grid gap-5.5">
      <ConnectHeading
        title={t(isInside ? 'connect.headingOther' : 'connect.heading')}
        object={<AgentParade />}
        after={isInside ? 1 : 3}
      >
        <span className="max-md:hidden">{t('connect.text')}</span>

        <span className="md:hidden">{t('connect.textPhone')}</span>
      </ConnectHeading>

      <div
        className={`relative rounded-box bg-lift ${isInside ? 'lg:p-3 lg:[&_.font-mono]:text-chapter' : ''}`}
      >
        <CommandTabs onCopy={connect.onCopy} />

        <ConnectStatus
          isWaiting={connect.isWaiting}
          problem={connect.problem}
        />
      </div>

      {isInside && <ConnectSteps />}

      <SendCommand email={email} />

      <WorksWith />
    </div>
  )
}
