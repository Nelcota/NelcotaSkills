import type { Outcome, Session, SessionState } from '#contract'

import { loadSession } from './session.operations'

type Known = { session: Session | null; state: SessionState }

/** Back on the page after this long, it asks again: the plan may have changed elsewhere. */
const STALE_MS = 60_000

const failureOf = () => (navigator.onLine ? 'unavailable' : 'offline')

/** Keeps in the browser who is signed in, as the server last said. */
const createServerStore = () => {
  const listeners = new Set<() => void>()
  let known: Known = { session: null, state: 'unknown' }
  let askedAt = 0

  const set = (next: Known) => {
    known = next

    for (const listener of listeners) listener()
  }

  const refresh = async () => {
    askedAt = Date.now()

    try {
      const outcome = await loadSession()

      if (outcome.ok) {
        const isOver = outcome.value === null && known.session !== null

        set({ session: outcome.value, state: isOver ? 'ended' : 'ready' })

        return
      }

      set({ ...known, state: known.session === null ? outcome.error : 'ready' })
    } catch {
      set({ ...known, state: known.session === null ? failureOf() : 'ready' })
    }
  }

  const refreshNow = () => void refresh()

  const refreshOldNews = () => {
    const isOld = Date.now() - askedAt > STALE_MS

    if (document.visibilityState === 'visible' && isOld) refreshNow()
  }

  return {
    refresh,
    read: () => known,
    end: () => set({ session: null, state: 'ended' }),
    forget: () => set({ session: null, state: 'ready' }),
    /** Shows a small change at once, before the server answers. */
    guess: (change: (session: Session) => Session) => {
      if (known.session !== null) set({ ...known, session: change(known.session) })
    },
    subscribe: (listener: () => void) => {
      if (listeners.size === 0) document.addEventListener('visibilitychange', refreshOldNews)

      listeners.add(listener)

      if (askedAt === 0) refreshNow()

      return () => {
        listeners.delete(listener)

        if (listeners.size === 0) {
          document.removeEventListener('visibilitychange', refreshOldNews)
        }
      }
    },
  }
}

export const serverStore = createServerStore()

/** What the screens hear: the end of the session is not a failure of what they asked. */
type Answer<Value, Failure extends string> = Outcome<Value, Exclude<Failure, 'signed-out'>>

const hearsEnd = <Value, Failure extends string>(
  outcome: Outcome<Value, Failure>,
): outcome is Answer<Value, Failure> => {
  return outcome.ok || outcome.error !== 'signed-out'
}

/** Asks something that changes nothing the screens show. */
export const ask = async <Value, Failure extends string = never>(
  call: () => Promise<Outcome<Value, Failure>>,
): Promise<Answer<Value, Failure>> => {
  try {
    const outcome = await call()

    if (hearsEnd(outcome)) return outcome

    serverStore.end()

    return { ok: false, error: 'unavailable' }
  } catch {
    return { ok: false, error: failureOf() }
  }
}

/** Asks for a change, and only answers when the screens already show it. */
export const act = async <Value, Failure extends string = never>(
  call: () => Promise<Outcome<Value, Failure>>,
): Promise<Answer<Value, Failure>> => {
  const outcome = await ask(call)

  if (outcome.ok) await serverStore.refresh()

  return outcome
}
