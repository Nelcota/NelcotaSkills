// What happens to each request of a tab, decided one by one: it passes, waits, is cut off, never gets an answer, or
// reaches the server and loses the answer on the way back.

import type { Cdp } from '../kit/cdp.ts'
import { isRecord } from '../kit/result.ts'

export type Fate = 'pass' | 'drop' | 'never' | 'lose' | { hold: number }

export type Asked = { url: string; isData: boolean; isWrite: boolean }

export type Network = {
  // How every request from now on is answered.
  decide: (rule: (asked: Asked) => Fate) => void
  // The requests a rule did not let pass, since the last decide().
  touched: () => Asked[]
}

const PATTERNS = ['XHR', 'Fetch', 'Script', 'Stylesheet'].map((resourceType) => ({ urlPattern: '*', resourceType, requestStage: 'Request' }))
const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])
const DATA_TYPES = new Set(['XHR', 'Fetch'])

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

// A GraphQL query goes by POST and only reads.
const isQuery = (body: unknown) => typeof body === 'string' && /"query"\s*:\s*"\s*(?:query\b|\{)/.test(body)

const askedOf = (params: Record<string, unknown>): Asked | null => {
  const { request } = params

  if (!isRecord(request)) return null


  const isData = DATA_TYPES.has(String(params['resourceType']))

  return { url: String(request['url']), isData, isWrite: isData && !READ_METHODS.has(String(request['method']).toUpperCase()) && !isQuery(request['postData']) }
}

export const isRead = (asked: Asked) => asked.isData && !asked.isWrite

export const controlNetwork = async (cdp: Cdp): Promise<Network> => {
  const state: { rule: (asked: Asked) => Fate; touched: Asked[] } = { rule: () => 'pass', touched: [] }

  const answer = async (requestId: string, asked: Asked) => {
    const fate = state.rule(asked)

    if (fate !== 'pass') state.touched.push(asked)

    if (fate === 'never') return

    if (fate === 'drop') {
      await cdp.send('Fetch.failRequest', { requestId, errorReason: 'ConnectionClosed' })

      return
    }

    if (typeof fate === 'object') await sleep(fate.hold)

    await cdp.send('Fetch.continueRequest', { requestId, ...(fate === 'lose' ? { interceptResponse: true } : {}) })
  }

  cdp.on('Fetch.requestPaused', (params) => {
    if (!isRecord(params)) return

    const requestId = String(params['requestId'])
    const asked = askedOf(params)

    // Only a request whose answer is to be lost pauses a second time, when that answer arrives.
    if ('responseStatusCode' in params || 'responseErrorReason' in params || asked === null) {
      cdp.send('Fetch.failRequest', { requestId, errorReason: 'ConnectionReset' }).catch(() => undefined)

      return
    }

    // A request the page gave up on meanwhile has no answer to take.
    answer(requestId, asked).catch(() => undefined)
  })

  await cdp.send('Fetch.enable', { patterns: PATTERNS })

  return {
    decide: (rule) => {
      state.rule = rule
      state.touched = []
    },
    touched: () => [...state.touched],
  }
}
