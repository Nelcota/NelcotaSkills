// Network chaos through the Fetch domain, the CDP side of Playwright's page.route(): the requests a mode needs
// pause, and the mode answers them. HTTP writes never reach the server (the guard stubs them, and sockets.ts
// mutes what a page sends over a WebSocket), data requests can be emptied, blanked, delayed, failed with 500 or
// cut off, and images can fail. No backend changes.

import { blankJsonBody } from '../net/json-blank.ts'
import { emptyJsonBody } from '../net/json-empty.ts'
import { isDataRequest, isJsonResponse, isSuccess, isWrite, jsonHeaders, rewrittenHeaders, type Header } from '../net/requests.ts'
import type { Cdp } from '../kit/cdp.ts'
import { isRecord } from '../kit/result.ts'
import { watchFrames } from './frames.ts'
import { guardSockets } from './sockets.ts'
import type { NetMode } from './scenarios.ts'

export type NetCounts = { data: number; rewritten: number; failed: number; delayed: number; stubbed: number }

// Long enough for a skeleton to show and for the content to shift when data lands.
const SLOW_DELAY = 2500
// A stubbed write answers after a beat, as a real server would, so a double click lands while it is pending.
const WRITE_DELAY = 300

// Every kind of request that can carry a write: fetch and XHR, form posts, beacons, reports. Scripts, styles,
// fonts, images and media are only ever read, so they no longer pause when the mode leaves them alone.
const WRITE_TYPES = ['Document', 'XHR', 'Fetch', 'Ping', 'CSPViolationReport', 'Other']
const DATA_TYPES = ['XHR', 'Fetch']
const DATA_MODES: ReadonlySet<NetMode> = new Set(['slow', 'error', 'offline', 'late', 'late-data'])
const IMAGE_MODES: ReadonlySet<NetMode> = new Set(['media', 'late'])
// Late, not slow: data and then pictures land on a page already painted, as on any connection but this one.
const LATE_DATA = 300
const LATE_IMAGE = 900
const REWRITE_MODES: ReadonlySet<NetMode> = new Set(['empty', 'empty-fields'])

export type Pattern = { urlPattern: '*'; resourceType: string; requestStage: 'Request' | 'Response' }

const pattern = (resourceType: string, requestStage: Pattern['requestStage']): Pattern => ({ urlPattern: '*', resourceType, requestStage })

// What pauses in a mode: the guard's request types, data requests when the mode changes them, images when they
// must fail, and the responses of data requests only when their bodies are rewritten.
export const patternsFor = (mode: NetMode, allowWrites: boolean): Pattern[] => {
  const requests = new Set([...(allowWrites ? [] : WRITE_TYPES), ...(DATA_MODES.has(mode) ? DATA_TYPES : []), ...(IMAGE_MODES.has(mode) ? ['Image'] : [])])
  const responses = REWRITE_MODES.has(mode) ? DATA_TYPES : []

  return [...[...requests].map((type) => pattern(type, 'Request')), ...responses.map((type) => pattern(type, 'Response'))]
}

type Paused = {
  requestId: string
  method: string
  url: string
  postData: string | undefined
  origin: string | null
  resourceType: string
  // Paused after the response arrived: a status, or the network error that replaced one.
  isResponse: boolean
  status: number | null
  headers: Header[]
}

const zeroCounts = (): NetCounts => ({ data: 0, rewritten: 0, failed: 0, delayed: 0, stubbed: 0 })

const readHeaders = (value: unknown): Header[] =>
  Array.isArray(value) ? value.filter(isRecord).map((header) => ({ name: String(header['name']), value: String(header['value']) })) : []

const originOf = (headers: unknown) => {
  if (!isRecord(headers)) return null


  const entry = Object.entries(headers).find(([name]) => name.toLowerCase() === 'origin')

  return typeof entry?.[1] === 'string' && entry[1] !== '' ? entry[1] : null
}

const readPaused = (params: unknown): Paused | null => {
  if (!isRecord(params) || typeof params['requestId'] !== 'string' || !isRecord(params['request'])) return null


  const request = params['request']

  return {
    requestId: params['requestId'],
    method: String(request['method']),
    url: String(request['url']),
    postData: typeof request['postData'] === 'string' ? request['postData'] : undefined,
    origin: originOf(request['headers']),
    resourceType: String(params['resourceType']),
    isResponse: 'responseStatusCode' in params || 'responseErrorReason' in params,
    status: typeof params['responseStatusCode'] === 'number' ? params['responseStatusCode'] : null,
    headers: readHeaders(params['responseHeaders']),
  }
}

const base64 = (text: string) => Buffer.from(text, 'utf8').toString('base64')

const fulfillJson = (cdp: Cdp, paused: Paused, status: number, body: string) =>
  cdp.send('Fetch.fulfillRequest', { requestId: paused.requestId, responseCode: status, responseHeaders: jsonHeaders(paused.origin), body: base64(body) })

const readBody = async (cdp: Cdp, requestId: string) => {
  const response = await cdp.send('Fetch.getResponseBody', { requestId })

  if (!isRecord(response) || typeof response['body'] !== 'string') return null


  return response['base64Encoded'] === true ? Buffer.from(response['body'], 'base64').toString('utf8') : response['body']
}

// A stubbed write: when it was sent and to which endpoint (method and URL without query or hash).
export type Write = { at: number; endpoint: string }

type State = { mode: NetMode; seed: number; allowWrites: boolean; slowDelay: number; counts: NetCounts; writes: Write[] }

// Captured synchronously when Fetch.requestPaused arrives so an async sleep never reads the next mode's state.
type RunSnapshot = { mode: NetMode; seed: number; allowWrites: boolean; slowDelay: number; counts: NetCounts; writes: Write[] }

const endpointOf = (paused: Paused) => `${paused.method.toUpperCase()} ${paused.url.split(/[?#]/)[0] ?? paused.url}`

// The most writes any one endpoint got since a moment: a double submit sends the same write twice, while an
// analytics beacon or a heartbeat beside it goes to another endpoint and is not counted with it.
export const repeatedWrites = (writes: readonly Write[], since: number) => {
  const counts = new Map<string, number>()

  for (const write of writes) {
    if (write.at >= since) counts.set(write.endpoint, (counts.get(write.endpoint) ?? 0) + 1)
  }

  return Math.max(0, ...counts.values())
}

const snapshotOf = (state: State): RunSnapshot => ({
  mode: state.mode,
  seed: state.seed,
  allowWrites: state.allowWrites,
  slowDelay: state.slowDelay,
  counts: state.counts,
  writes: state.writes,
})

const rewriteBody = (body: string, snap: RunSnapshot) => (snap.mode === 'empty' ? emptyJsonBody(body) : blankJsonBody(body, snap.seed))

// Response stage: rewrite the JSON body of a successful data request, or let it through.
const isRewritable = (paused: Paused, snap: RunSnapshot) => {
  if (snap.mode !== 'empty' && snap.mode !== 'empty-fields') return false


  return paused.status !== null && isSuccess(paused.status) && isJsonResponse(paused.headers)
}

const onResponse = async (cdp: Cdp, paused: Paused, snap: RunSnapshot) => {
  const isRewrite = isRewritable(paused, snap)
  const body = isRewrite ? await readBody(cdp, paused.requestId) : null
  const rewritten = body === null ? null : rewriteBody(body, snap)

  if (rewritten === null) return cdp.send('Fetch.continueRequest', { requestId: paused.requestId })


  snap.counts.rewritten += 1

  return cdp.send('Fetch.fulfillRequest', { requestId: paused.requestId, responseCode: paused.status ?? 200, responseHeaders: rewrittenHeaders(paused.headers), body: base64(rewritten) })
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

// Request stage: the guard first, then the mode for data requests and images.
const onRequest = async (cdp: Cdp, paused: Paused, snap: RunSnapshot) => {
  const { requestId } = paused

  if (!snap.allowWrites && isWrite(paused.method, paused.postData)) {
    snap.counts.stubbed += 1
    snap.writes.push({ at: Date.now(), endpoint: endpointOf(paused) })
    await sleep(WRITE_DELAY)

    return fulfillJson(cdp, paused, 200, '{}')
  }

  if (isDataRequest(paused.resourceType)) return onDataRequest(cdp, paused, snap)

  if (snap.mode === 'media' && paused.resourceType === 'Image') {
    snap.counts.failed += 1

    return cdp.send('Fetch.failRequest', { requestId, errorReason: 'Failed' })
  }

  if (snap.mode === 'late' && paused.resourceType === 'Image') await sleep(LATE_IMAGE)


  return cdp.send('Fetch.continueRequest', { requestId })
}

const onDataRequest = async (cdp: Cdp, paused: Paused, snap: RunSnapshot) => {
  const { requestId } = paused

  snap.counts.data += 1

  if (snap.mode === 'slow') {
    snap.counts.delayed += 1
    await sleep(snap.slowDelay)

    return cdp.send('Fetch.continueRequest', { requestId })
  }

  if (snap.mode === 'late' || snap.mode === 'late-data') await sleep(LATE_DATA)

  if (snap.mode === 'error') {
    snap.counts.failed += 1

    return fulfillJson(cdp, paused, 500, '{"error":"Internal Server Error"}')
  }

  if (snap.mode === 'offline') {
    snap.counts.failed += 1

    return cdp.send('Fetch.failRequest', { requestId, errorReason: 'InternetDisconnected' })
  }

  return cdp.send('Fetch.continueRequest', { requestId })
}

export type Network = {
  setMode: (mode: NetMode) => Promise<void>
  counts: () => NetCounts
  repeatedWritesSince: (time: number) => number
}

// Fetch.enable again replaces the patterns; with none left, interception stops.
const applyPatterns = (client: Cdp, patterns: readonly Pattern[]) => (patterns.length === 0 ? client.send('Fetch.disable') : client.send('Fetch.enable', { patterns }))

// Each client, the page or one of its out-of-process frames, pauses its own requests and answers them.
const listen = (client: Cdp, state: State) =>
  client.on('Fetch.requestPaused', (params) => {
    const paused = readPaused(params)

    if (paused === null) return

    const snap = snapshotOf(state)
    const handle = paused.isResponse ? onResponse(client, paused, snap) : onRequest(client, paused, snap)

    // A request the page cancelled meanwhile cannot be answered; that is not an error of the audit.
    handle.catch(() => client.send('Fetch.continueRequest', { requestId: paused.requestId }).catch(() => undefined))
  })

// The page must take the patterns (the guard depends on it); a frame that went away meanwhile is dropped.
const createInterceptor = (cdp: Cdp, allowWrites: boolean) => {
  const frames = new Set<Cdp>()
  const applied: { key: string; patterns: Pattern[] } = { key: '', patterns: [] }

  const applyToFrame = (frame: Cdp) => applyPatterns(frame, applied.patterns).catch(() => void frames.delete(frame))

  return {
    addFrame: async (frame: Cdp) => {
      frames.add(frame)
      await applyToFrame(frame)
    },
    setMode: async (mode: NetMode) => {
      const patterns = patternsFor(mode, allowWrites)
      const key = JSON.stringify(patterns)

      if (key === applied.key) return

      applied.key = key
      applied.patterns = patterns
      await applyPatterns(cdp, patterns)
      await Promise.all([...frames].map(applyToFrame))
    },
  }
}

export const installNetwork = async (cdp: Cdp, options: { seed: number; allowWrites: boolean; slowDelay?: number }): Promise<Network> => {
  const state: State = { mode: 'none', seed: options.seed, allowWrites: options.allowWrites, slowDelay: options.slowDelay ?? SLOW_DELAY, counts: zeroCounts(), writes: [] }
  const interceptor = createInterceptor(cdp, options.allowWrites)
  const intercept = interceptor.setMode

  listen(cdp, state)

  if (!options.allowWrites) await guardSockets(cdp)

  await intercept(state.mode)
  // A cross-site frame is its own target: the page's Fetch domain never sees its requests, so it gets the guard too.
  await watchFrames(cdp, async (frame) => {
    listen(frame, state)

    if (!options.allowWrites) await guardSockets(frame)

    await interceptor.addFrame(frame)
  })

  return {
    setMode: async (mode) => {
      state.mode = mode
      state.counts = zeroCounts()
      state.writes = []
      await intercept(mode)
    },
    counts: () => ({ ...state.counts }),
    repeatedWritesSince: (time) => repeatedWrites(state.writes, time),
  }
}
