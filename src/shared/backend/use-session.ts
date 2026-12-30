import { useSyncExternalStore } from 'react'

import type { Session, SessionState } from '#contract'

import { backend } from './backend'

const readNothing = () => null

/** Who is signed in, or null. Null too while the page is prerendered and hydrates. */
export const useSession = (): Session | null => {
  return useSyncExternalStore(backend.subscribe, backend.readSession, readNothing)
}

const readUnknown = () => 'unknown' as const

/** What is known of the session: nothing yet in the prerendered page and until it hydrates. */
export const useSessionState = (): SessionState => {
  return useSyncExternalStore(backend.subscribe, backend.readState, readUnknown)
}

/** False while it is not known whether somebody is signed in. */
export const useIsReady = () => useSessionState() !== 'unknown'

const subscribeToNothing = () => () => undefined

/** False in the prerendered page and until React takes it over: the address is not known yet. */
export const useIsHydrated = () => {
  return useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false,
  )
}
