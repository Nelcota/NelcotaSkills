import { Link } from '@tanstack/react-router'

import type { AssistantName, Device } from '#shared/backend'
import { t } from '#shared/i18n'
import { BrandLogo, Icon } from '#shared/ui'

import { CONNECTABLE, joinNames } from '../connect.service'
import { ConnectHeading } from './connect-heading'

type ConnectedStepProps = {
  device: Device
  skillCount: number
}

const AssistantRow = ({
  assistant,
  skillCount,
}: {
  assistant: AssistantName
  skillCount: number
}) => {
  const { name, logo } = CONNECTABLE[assistant]

  return (
    <li className="flex items-center gap-3 px-4.5 py-4">
      <BrandLogo logo={logo} />

      <p className="mr-auto">
        <b className="block font-semibold">{name}</b>

        <span className="block text-note whitespace-nowrap text-muted">
          {t('connect.skillsReady', { count: skillCount })}
        </span>
      </p>

      <span className="flex items-center gap-2 font-semibold">
        <Icon
          name="check"
          className="size-4.5"
        />

        {t('connect.connected')}
      </span>
    </li>
  )
}

/** Done: which assistants have the skills, and where to go now. */
export const ConnectedStep = ({ device, skillCount }: ConnectedStepProps) => {
  const names = joinNames(device.assistants)
  const isOne = device.assistants.length === 1

  return (
    <div className="grid animate-enter gap-5.5">
      <ConnectHeading
        title={t(isOne ? 'connect.connectedOne' : 'connect.connectedMany', { names })}
      >
        {t(isOne ? 'connect.readyOne' : 'connect.readyMany', { count: skillCount })}
      </ConnectHeading>

      <div className="lit-edge relative rounded-box well">
        <ul className="divide-y divide-line">
          {device.assistants.map((assistant) => (
            <AssistantRow
              key={assistant}
              assistant={assistant}
              skillCount={skillCount}
            />
          ))}
        </ul>

        <p className="flex items-center gap-3 px-4.5 pt-1 pb-4.5 text-note text-muted">
          <Icon
            name={device.kind === 'laptop' ? 'laptop' : 'computer'}
            className="size-5 shrink-0"
          />

          {t('connect.deviceNow', { name: device.name })}
        </p>
      </div>

      <Link
        to="/minhas-skills"
        className="button w-full button-light"
      >
        {t('connect.seeSkills')}
      </Link>
    </div>
  )
}
