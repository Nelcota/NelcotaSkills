// Copied from kit/cdp.ts by `bun run sync:kit`: edit the original, then run it again.

// A minimal Chrome DevTools Protocol client over the runtime's built-in WebSocket: no dependency.
// Flattened target sessions (session(id)) share the one socket with the browser-level client.

import { isRecord } from './result.ts'

type Pending = { resolve: (value: unknown) => void; reject: (error: Error) => void; method: string }
type Listener = (params: unknown) => void
type Abort = (error: Error) => void

// A call the browser never answers (a page stuck in a dialog or a script loop) fails instead of hanging the run.
const CALL_TIMEOUT = 45_000
const CONNECT_TIMEOUT = 15_000
const NO_ANSWER = 'no answer from the browser'

// A page stuck in a script loop stays stuck at every size: one wait tells, and the next runs need not repeat it.
export const isUnanswered = (message: string) => message.includes(NO_ANSWER)

export type Waiter = { done: Promise<unknown>; cancel: () => void }

export type Cdp = {
  send: (method: string, params?: object) => Promise<unknown>
  on: (method: string, listener: Listener) => () => void
  once: (method: string, timeout: number) => Waiter
  session: (sessionId: string) => Cdp
  close: () => void
}

type Transport = {
  socket: WebSocket
  pending: Map<number, Pending>
  listeners: Map<string, Set<Listener>>
  waiters: Set<Abort>
  counter: { next: number }
  state: { isClosed: boolean }
}

const CLOSED_MESSAGE = 'the browser closed the connection'

// Sending on a closed socket does nothing, so a call made after the close would wait its whole timeout.
const isClosed = (transport: Transport) =>
  transport.state.isClosed || transport.socket.readyState === WebSocket.CLOSING || transport.socket.readyState === WebSocket.CLOSED

const waitFor = (on: Cdp['on'], transport: Transport, method: string, timeout: number): Waiter => {
  const { waiters } = transport
  const handle: { cancel: () => void } = { cancel: () => undefined }
  const done = new Promise<unknown>((resolve, reject) => {
    if (isClosed(transport)) {
      reject(new Error(`${method}: ${CLOSED_MESSAGE}`))

      return
    }

    const abort: Abort = (error) => {
      handle.cancel()
      reject(error)
    }

    const off = on(method, (params) => {
      handle.cancel()
      resolve(params)
    })
    const timer = setTimeout(() => abort(new Error(`${method}: no event after ${String(timeout)} ms`)), timeout)

    waiters.add(abort)

    handle.cancel = () => {
      clearTimeout(timer)
      waiters.delete(abort)
      off()
    }
  })

  return { done, cancel: () => handle.cancel() }
}

const eventKey = (sessionId: string | null, method: string) => (sessionId === null ? method : `${sessionId}:${method}`)

const dispatchEvent = (message: Record<string, unknown>, listeners: Map<string, Set<Listener>>) => {
  const method = message['method']

  if (typeof method !== 'string') return

  const sessionId = typeof message['sessionId'] === 'string' ? message['sessionId'] : null

  for (const listener of listeners.get(eventKey(sessionId, method)) ?? []) listener(message['params'])
}

const settleCall = (message: Record<string, unknown>, pending: Map<number, Pending>) => {
  const id = message['id']

  if (typeof id !== 'number') return

  const waiting = pending.get(id)

  if (waiting === undefined) return

  pending.delete(id)

  const error = message['error']

  if (isRecord(error)) {
    waiting.reject(new Error(`${waiting.method}: ${String(error['message'])}`))

    return
  }

  waiting.resolve(message['result'])
}

const handleMessage = (raw: unknown, transport: Transport) => {
  if (typeof raw !== 'string') return

  const message: unknown = JSON.parse(raw)

  if (!isRecord(message)) return

  if (typeof message['method'] === 'string') {
    dispatchEvent(message, transport.listeners)

    return
  }

  settleCall(message, transport.pending)
}

const rejectAll = (transport: Transport) => {
  transport.state.isClosed = true

  for (const waiting of transport.pending.values()) waiting.reject(new Error(`${waiting.method}: ${CLOSED_MESSAGE}`))

  for (const abort of transport.waiters) abort(new Error(CLOSED_MESSAGE))

  transport.pending.clear()
  transport.waiters.clear()
}

const sendCommand = (transport: Transport, sessionId: string | null, method: string, params: object) =>
  new Promise<unknown>((resolve, reject) => {
    if (isClosed(transport)) {
      reject(new Error(`${method}: ${CLOSED_MESSAGE}`))

      return
    }

    transport.counter.next += 1

    const id = transport.counter.next
    const timer = setTimeout(() => {
      transport.pending.delete(id)
      reject(new Error(`${method}: ${NO_ANSWER} after ${String(CALL_TIMEOUT)} ms`))
    }, CALL_TIMEOUT)

    const complete = (finish: () => void) => {
      clearTimeout(timer)
      finish()
    }

    transport.pending.set(id, { resolve: (value) => complete(() => resolve(value)), reject: (error) => complete(() => reject(error)), method })

    const payload = sessionId === null ? { id, method, params } : { id, method, params, sessionId }

    try {
      transport.socket.send(JSON.stringify(payload))
    } catch (error) {
      clearTimeout(timer)
      transport.pending.delete(id)
      reject(error instanceof Error ? error : new Error(String(error)))
    }
  })

const createClient = (transport: Transport, sessionId: string | null): Cdp => {
  const on = (method: string, listener: Listener) => {
    const key = eventKey(sessionId, method)
    const set = transport.listeners.get(key) ?? new Set<Listener>()

    set.add(listener)
    transport.listeners.set(key, set)

    return () => {
      set.delete(listener)
    }
  }

  return {
    send: (method, params = {}) => sendCommand(transport, sessionId, method, params),
    on,
    once: (method, timeout) => waitFor(on, transport, method, timeout),
    session: (id) => createClient(transport, id),
    close: () => transport.socket.close(),
  }
}

export const connectCdp = (url: string) =>
  new Promise<Cdp>((resolve, reject) => {
    const socket = new WebSocket(url)
    const transport: Transport = { socket, pending: new Map(), listeners: new Map(), waiters: new Set(), counter: { next: 0 }, state: { isClosed: false } }
    const timer = setTimeout(() => {
      socket.close()
      reject(new Error(`timed out opening the DevTools socket at ${url}`))
    }, CONNECT_TIMEOUT)

    socket.addEventListener('message', (event: MessageEvent<unknown>) => handleMessage(event.data, transport))
    socket.addEventListener('close', () => rejectAll(transport))
    socket.addEventListener('error', () => rejectAll(transport))
    socket.addEventListener('open', () => {
      clearTimeout(timer)
      resolve(createClient(transport, null))
    })
    socket.addEventListener('error', () => {
      clearTimeout(timer)
      reject(new Error(`cannot open the DevTools socket at ${url}`))
    })
  })
