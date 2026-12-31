import { useSyncExternalStore } from 'react'

import { demo, type DemoMail } from '#shared/backend'

const NONE: readonly DemoMail[] = []

const readNothing = () => NONE

/** The messages the demo sent in this browser, newest first. None in the prerendered page. */
export const useInbox = (): readonly DemoMail[] => {
  return useSyncExternalStore(demo.inbox.subscribe, demo.inbox.read, readNothing)
}
