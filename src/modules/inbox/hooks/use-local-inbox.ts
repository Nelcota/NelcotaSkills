import { useSyncExternalStore } from 'react'

import { localInbox } from '#shared/backend'

const readNothing = () => null

/** The messages this computer kept, asked for again while the page is open. */
export const useLocalInbox = () => {
  return useSyncExternalStore(localInbox.subscribe, localInbox.read, readNothing)
}
