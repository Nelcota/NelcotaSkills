// What a click sets off outside the page's own screen: requests, pages, windows, downloads, questions and errors.

import type { Cdp } from '../kit/cdp.ts'
import { isRecord } from '../kit/result.ts'

export type Trace = {
  // The document that replaced this one, or the address that changed inside it.
  hasNewPage: boolean
  status: number | null
  // Answers in the order they came, in words: "opens a new tab".
  answers: string[]
  // Requests held because they would write. Only to the page's own site: a visit counter is no answer.
  saves: string[]
  reads: string[]
  pending: Set<string>
  error: string | null
}

const READS = new Set(['GET', 'HEAD', 'OPTIONS'])
const HTTP_ERROR = 400
const LAST_LABELS = 2
// The browser prepares a page when the pointer is over its link: no answer to a click.
const PREFETCH = ['purpose', 'sec-purpose', 'next-router-prefetch', 'next-router-segment-prefetch', 'x-moz']

const clean = (): Trace => ({ hasNewPage: false, status: null, answers: [], saves: [], reads: [], pending: new Set(), error: null })

const hostOf = (url: string) => (URL.canParse(url) ? new URL(url).hostname : '')

const siteOf = (host: string) => (/^[\d.:[\]]+$/.test(host) ? host : host.split('.').slice(-LAST_LABELS).join('.'))

export const isSameSite = (a: string, b: string) => siteOf(hostOf(a)) === siteOf(hostOf(b))

const requestOf = (params: unknown) => {
  const request = isRecord(params) ? params['request'] : undefined

  if (!isRecord(params) || !isRecord(request)) return null

  const headers = isRecord(request['headers']) ? Object.keys(request['headers']).map((name) => name.toLowerCase()) : []

  return {
    id: String(params['requestId']),
    type: String(params['type'] ?? params['resourceType']),
    method: String(request['method']).toUpperCase(),
    url: String(request['url']),
    isPrefetch: headers.some((name) => PREFETCH.includes(name)),
  }
}

// "POST /api/orders": enough to find it in the code, and nothing of what was sent.
const wordsOf = (method: string, url: string) => `${method} ${URL.canParse(url) ? new URL(url).pathname : url}`

type Watch = {
  cdp: Cdp
  pageUrl: () => string
  state: { isOn: boolean; trace: Trace }
  // Only what happens after the click is of interest.
  during: (event: string, listener: (params: Record<string, unknown>) => void) => void
}

const watchPage = ({ state, during }: Watch) => {
  during('Page.frameNavigated', ({ frame }) => {
    if (isRecord(frame) && frame['parentId'] === undefined) state.trace.hasNewPage = true
  })
  during('Page.downloadWillBegin', () => state.trace.answers.push('downloads a file'))
  during('Page.fileChooserOpened', () => state.trace.answers.push('asks for a file'))
  during('Runtime.exceptionThrown', ({ exceptionDetails }) => {
    const thrown = isRecord(exceptionDetails) ? exceptionDetails['exception'] : undefined

    state.trace.error ??= String(isRecord(thrown) ? (thrown['description'] ?? thrown['value']) : 'an error').split('\n')[0] ?? ''
  })
}

const watchRequests = ({ state, during, pageUrl }: Watch) => {
  during('Network.requestWillBeSent', (params) => {
    const request = requestOf(params)

    if (request === null || request.isPrefetch || request.type === 'Ping' || !isSameSite(request.url, pageUrl())) return

    if (!['Fetch', 'XHR', 'Document'].includes(request.type) || !READS.has(request.method)) return

    state.trace.reads.push(wordsOf(request.method, request.url))
    state.trace.pending.add(request.id)
  })
  during('Network.responseReceived', ({ type, response }) => {
    if (type === 'Document' && isRecord(response) && typeof response['status'] === 'number') state.trace.status = response['status']
  })

  for (const event of ['Network.loadingFinished', 'Network.loadingFailed']) {
    during(event, ({ requestId }) => state.trace.pending.delete(String(requestId)))
  }
}

// Everything that would write stops here, wherever it goes; the rest passes.
const hold = ({ cdp, state, pageUrl }: Watch) => {
  cdp.on('Fetch.requestPaused', (params) => {
    const request = requestOf(params)

    if (request === null) return

    if (READS.has(request.method) || !state.isOn) {
      cdp.send('Fetch.continueRequest', { requestId: request.id }).catch(() => undefined)

      return
    }

    if (request.type !== 'Ping' && isSameSite(request.url, pageUrl())) state.trace.saves.push(wordsOf(request.method, request.url))

    cdp.send('Fetch.failRequest', { requestId: request.id, errorReason: 'BlockedByClient' }).catch(() => undefined)
  })
}

// A yes could delete something; opening the question is answer enough. Only "Leave site?" is let through.
const answerQuestions = ({ cdp, state }: Watch) => {
  cdp.on('Page.javascriptDialogOpening', (params) => {
    const type = isRecord(params) ? params['type'] : ''

    if (state.isOn && type !== 'beforeunload') state.trace.answers.push('asks a question')

    cdp.send('Page.handleJavaScriptDialog', { accept: !state.isOn || type === 'beforeunload' }).catch(() => undefined)
  })
}

export const watchClicks = (cdp: Cdp, pageUrl: () => string) => {
  const state = { isOn: false, trace: clean() }

  const during: Watch['during'] = (event, listener) => {
    cdp.on(event, (params) => {
      if (state.isOn && isRecord(params)) listener(params)
    })
  }

  for (const watch of [watchPage, watchRequests, hold, answerQuestions]) watch({ cdp, pageUrl, state, during })

  return {
    start: async () => {
      await cdp.send('Fetch.enable', { patterns: [{ urlPattern: '*', requestStage: 'Request' }] })
      state.trace = clean()
      state.isOn = true
    },
    add: (answer: string) => {
      if (state.isOn) state.trace.answers.push(answer)
    },
    now: () => state.trace,
  }
}

export const isBroken = (trace: Trace) => trace.status !== null && trace.status >= HTTP_ERROR
