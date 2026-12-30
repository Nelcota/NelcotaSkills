import { useEffect, useState } from 'react'

import { BrandLogo, isCalm } from '#shared/ui'

import { CONNECTABLE } from '../connect.service'

const TURN_MS = 2000
const AGENTS = Object.values(CONNECTABLE)

/** Every assistant in turn, in the place of a word: the same opening the home page has. */
export const AgentParade = () => {
  const [turn, setTurn] = useState(0)

  useEffect(() => {
    if (isCalm()) return

    const timer = setInterval(() => setTurn((current) => current + 1), TURN_MS)

    return () => clearInterval(timer)
  }, [])

  const agent = AGENTS[turn % AGENTS.length]

  if (agent === undefined) return null

  return (
    <span
      key={agent.name}
      className="act-swap"
    >
      <BrandLogo
        logo={agent.logo}
        className="size-title-object"
      />
    </span>
  )
}
