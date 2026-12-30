import type { LocalMail } from '#contract'

import { act, ask } from './server-store'
import { loadLocalInbox, moveLocalClock } from './session.operations'

type LocalInbox = {
  mails: LocalMail[]
  /** The day the calendar of the local site is on. */
  today: string
}

const ASK_EVERY_MS = 2000

const createLocalInbox = () => {
  const listeners = new Set<() => void>()
  let inbox: LocalInbox | null = null
  let timer: ReturnType<typeof setInterval> | undefined

  const refresh = async () => {
    const outcome = await ask(() => loadLocalInbox())

    if (!outcome.ok) return

    inbox = outcome.value

    for (const listener of listeners) listener()
  }

  const refreshNow = () => void refresh()

  return {
    read: () => inbox,
    subscribe: (listener: () => void) => {
      if (listeners.size === 0) {
        timer = setInterval(refreshNow, ASK_EVERY_MS)
        refreshNow()
      }

      listeners.add(listener)

      return () => {
        listeners.delete(listener)

        if (listeners.size === 0) clearInterval(timer)
      }
    },
    /** Moves the calendar, to see a charge or an ending without waiting for it. */
    moveCalendar: async (days: number) => {
      const outcome = await act(() => moveLocalClock({ data: { days } }))

      await refresh()

      return outcome
    },
  }
}

/** The messages a developer's computer kept instead of sending. Null until they are known. */
export const localInbox = createLocalInbox()
