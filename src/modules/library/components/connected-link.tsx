import { Link } from '@tanstack/react-router'

import type { Device } from '#shared/backend'
import { BrandLogo, connectedAssistants } from '#shared/ui'

import { describeConnected } from '../library.service'

type ConnectedLinkProps = {
  devices: readonly Device[]
}

/** The assistants in use, and the way to connect another. */
export const ConnectedLink = ({ devices }: ConnectedLinkProps) => {
  const assistants = connectedAssistants(devices)

  if (assistants.length === 0) return null

  return (
    <Link
      to="/conectar"
      className="button button-small max-w-full font-normal button-outline lg:hidden"
    >
      {assistants.map(({ logo }) => (
        <BrandLogo
          key={logo}
          logo={logo}
          className="size-5"
        />
      ))}

      <span className="ml-1 min-w-0">{describeConnected(assistants)}</span>
    </Link>
  )
}
