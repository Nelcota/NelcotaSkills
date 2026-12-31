import { backend, useSessionState } from '#shared/backend'

import { Offline } from './offline'
import { ServerError } from './server-error'
import { SessionEnded } from './session-ended'

const askAgain = () => void backend.refresh()

/** The page for when it cannot be known who is signed in, or null when there is no problem. */
export const useSessionProblem = () => {
  const state = useSessionState()

  if (state === 'ended') return <SessionEnded />

  if (state === 'offline') return <Offline onRetry={askAgain} />

  if (state === 'unavailable') return <ServerError onRetry={askAgain} />

  return null
}
