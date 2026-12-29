// Copied from kit/load.ts by `bun run sync:kit`: edit the original, then run it again.

// Opens a page and waits until it can be measured, the way a person would: the load event when it comes, and the
// parsed page when an image or a tracker that never answers holds that event back. Then the requests still in flight
// get a moment, so a list that arrives late is on the screen.

import { isUnanswered, type Cdp } from './cdp.ts'
import { isRecord } from './result.ts'

// Starts the navigation; false when it stays in the document, which fires no load event.
type Start = () => Promise<boolean>
type Timer = { done: Promise<void>; cancel: () => void }

const LIMIT = 30_000
const CRASHED = 'crashed the browser tab'
const UNFINISHED = 'did not finish loading'
// Linux may hold a tab that crashed while it saves its memory, and until then the browser takes it for alive.
const FROZEN = 'loaded and then stopped answering: a script may be running without end, or the tab crashed'
const PATIENCE = 8000
const PATIENCE_AFTER = 1500
const STALLED = 5000
const POLL = 100
const QUIET = 200
const SETTLE_LIMIT = 5000
const FONT_LIMIT = 3000
// Requests that bring content. Images, trackers and streams that stay open change nothing the audit reads.
const CONTENT = new Set(['Fetch', 'XHR', 'Script', 'Stylesheet'])
const PAGE_TYPES = new Set(['text/html', 'application/xhtml+xml'])

// The fonts the page asked for, or a few seconds: a font server that hangs leaves the fallback on screen. The browser
// also holds this answer while anything else on the page loads, so with no font on the way there is nothing to wait for.
export const FONTS_READY = `(document.readyState !== 'complete' && document.fonts.status === 'loaded'
  ? Promise.resolve()
  : Promise.race([document.fonts.ready.then(() => undefined), new Promise((resolve) => setTimeout(resolve, ${String(FONT_LIMIT)}))]))`

// The tab is gone or stuck in a script: nothing more can be asked of it.
export const isDead = (message: string) => isUnanswered(message) || message.includes(CRASHED) || message.includes(FROZEN)

// Nor will the page open at another size: one wait tells.
export const isHopeless = (message: string) => isDead(message) || message.includes(UNFINISHED)

const timer = (ms: number): Timer => {
  const handle: { cancel: () => void } = { cancel: () => undefined }
  const done = new Promise<void>((resolve) => {
    const id = setTimeout(resolve, ms)

    handle.cancel = () => clearTimeout(id)
  })

  return { done, cancel: () => handle.cancel() }
}

const readText = async (cdp: Cdp, expression: string) => {
  const response = await cdp.send('Runtime.evaluate', { expression, returnByValue: true })
  const result = isRecord(response) ? response['result'] : undefined

  return isRecord(result) ? result['value'] : undefined
}

// Requests that outlived the wait once: a run does not wait for them again, in this tab or another.
const endless = new Set<string>()

// Requests in flight, by id.
const watchContent = (cdp: Cdp) => {
  const inflight = new Map<string, string>()

  cdp.on('Network.requestWillBeSent', (params) => {
    const request = isRecord(params) ? params['request'] : undefined

    if (!isRecord(params) || !isRecord(request) || !CONTENT.has(String(params['type']))) return

    const url = String(request['url'])

    if (!endless.has(url)) inflight.set(String(params['requestId']), url)
  })

  for (const event of ['Network.loadingFinished', 'Network.loadingFailed']) {
    cdp.on(event, (params) => {
      if (isRecord(params)) inflight.delete(String(params['requestId']))
    })
  }

  // One request often starts the next: the network has to stay silent for a moment.
  const untilQuiet = async (left: number, quiet: number): Promise<void> => {
    if (left <= 0 || quiet >= QUIET) return

    await timer(POLL).done
    await untilQuiet(left - POLL, inflight.size === 0 ? quiet + POLL : 0)
  }

  return {
    clear: () => inflight.clear(),
    settle: async () => {
      await timer(POLL).done

      await untilQuiet(SETTLE_LIMIT, inflight.size === 0 ? QUIET : 0)

      for (const url of inflight.values()) endless.add(url)

      inflight.clear()
    },
  }
}

// An image, a JSON answer or a PDF opens in the browser too, and would be audited as a page with nothing wrong.
const checkIsPage = async (cdp: Cdp, url: string) => {
  const type = await readText(cdp, 'document.contentType')

  if (typeof type === 'string' && !PAGE_TYPES.has(type)) throw new Error(`${url} is ${type}, not an HTML page`)
}

// Any of these says the request left the browser: from there on a slow server is given all the time there is.
const MOVING = ['Network.requestWillBeSentExtraInfo', 'Network.responseReceived', 'Fetch.requestPaused', 'Page.frameNavigated']

// A browser that has just started, on a busy machine, now and then records the first navigation and never sends it.
// Asked again, it goes.
const startMoving = async (cdp: Cdp, start: Start) => {
  const state = { hasMoved: false }
  const patience = timer(STALLED)

  const offs = MOVING.map((event) =>
    cdp.on(event, () => {
      state.hasMoved = true
    }),
  )

  const first = start()
  const stalled = patience.done.then(() => (state.hasMoved ? first : null))

  // Asking again ends the first navigation, and its failure is no news.
  first.catch(() => undefined)

  try {
    return (await Promise.race([first, stalled])) ?? (await start())
  } finally {
    patience.cancel()

    for (const off of offs) off()
  }
}

// One run audits one site: what held its load event back once will do it on every navigation.
const heldBack = { once: false }

// Which of these comes first: the load event, the parsed page once patience ran out, a crash, or the limit.
const race = async (cdp: Cdp, url: string, start: Start) => {
  const state = { isOver: false, hasLoaded: false }
  const patience = timer(heldBack.once ? PATIENCE_AFTER : PATIENCE)
  const limit = timer(LIMIT)
  const offs: Array<() => void> = []
  const loaded = new Promise<void>((resolve) => {
    offs.push(cdp.on('Page.loadEventFired', () => resolve()))
  })
  const crashed = new Promise<never>((_resolve, reject) => {
    offs.push(cdp.on('Inspector.targetCrashed', () => reject(new Error(`${url} ${CRASHED}`))))
  })
  const expired = limit.done.then(() => {
    throw new Error(state.hasLoaded ? `${url} ${FROZEN}` : `${url} ${UNFINISHED} in ${String(LIMIT / 1000)} s`)
  })

  const parsed = async () => {
    await patience.done

    if (!state.isOver) heldBack.once = true

    while (!state.isOver) {
      if ((await readText(cdp, 'document.readyState')) !== 'loading') return

      await timer(POLL).done
    }
  }

  const open = async () => {
    if (await startMoving(cdp, start)) await Promise.race([loaded, parsed()])

    state.hasLoaded = true

    await checkIsPage(cdp, url)
  }

  try {
    await Promise.race([open(), crashed, expired])
  } finally {
    state.isOver = true
    patience.cancel()
    limit.cancel()

    for (const off of offs) off()
  }
}

export const createLoader = (cdp: Cdp) => {
  const content = watchContent(cdp)

  return {
    // Waits for the requests in flight now, for a few seconds at most.
    settle: content.settle,
    open: async (url: string, start: Start) => {
      content.clear()

      // Crashes are only reported to a client that asked.
      await cdp.send('Inspector.enable')
      await race(cdp, url, start)
    },
  }
}
