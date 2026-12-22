// A navigation the browser records and never sends: rare in a real one, so the browser here is a stand-in.

import { expect, test } from 'bun:test'

import type { Cdp } from '#kit/cdp.ts'
import { createLoader } from '#kit/load.ts'

type Listener = (params: unknown) => void

const fakeBrowser = () => {
  const listeners = new Map<string, Set<Listener>>()

  const on: Cdp['on'] = (method, listener) => {
    const known = listeners.get(method) ?? new Set()

    known.add(listener)
    listeners.set(method, known)

    return () => {
      known.delete(listener)
    }
  }

  const cdp: Cdp = {
    on,
    send: () => Promise.resolve({ result: { value: 'text/html' } }),
    once: () => ({ done: Promise.resolve(null), cancel: () => undefined }),
    session: () => cdp,
    close: () => undefined,
  }

  const tell = (method: string) => {
    for (const listener of listeners.get(method) ?? []) listener({})
  }

  return { cdp, tell }
}

const TIMEOUT = 15_000

test.concurrent(
  'a request that never left the browser is made again',
  async () => {
    const { cdp, tell } = fakeBrowser()
    let asked = 0

    await createLoader(cdp).open('http://localhost/', () => {
      asked += 1

      if (asked === 1) return new Promise(() => undefined)

      setTimeout(() => tell('Page.loadEventFired'), 10)

      return Promise.resolve(true)
    })

    expect(asked).toBe(2)
  },
  TIMEOUT,
)

test.concurrent(
  'a slow server is waited for, never asked twice',
  async () => {
    const { cdp, tell } = fakeBrowser()
    let asked = 0

    await createLoader(cdp).open('http://localhost/', async () => {
      asked += 1
      tell('Network.requestWillBeSentExtraInfo')
      await Bun.sleep(7000)
      setTimeout(() => tell('Page.loadEventFired'), 10)

      return true
    })

    expect(asked).toBe(1)
  },
  TIMEOUT,
)
