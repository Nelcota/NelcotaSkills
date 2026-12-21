// One browser tab driven over CDP: viewport, navigation, real keys, typing, pasting, clicks and screenshots.

import { writeFileSync } from 'node:fs'

import type { Cdp } from '../kit/cdp.ts'
import { isRecord } from '../kit/result.ts'

export type Page = {
  cdp: Cdp
  evaluate: (expression: string) => Promise<unknown>
  nodeOf: (expression: string) => Promise<number | null>
  navigate: (url: string) => Promise<void>
  setViewport: (width: number, height: number, mobile: boolean) => Promise<void>
  enter: () => Promise<void>
  type: (text: string) => Promise<void>
  paste: (text: string) => Promise<void>
  click: (point: { x: number; y: number }) => Promise<void>
  wait: (ms: number) => Promise<void>
  screenshot: (path: string, maxHeight: number) => Promise<void>
}

// The audit looks at a still page: transitions and animations jump to their end.
const FREEZE_ID = 'nelcota-forms-freeze'
const FREEZE_CSS = '*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition-duration:0s!important;transition-delay:0s!important;scroll-behavior:auto!important}'
const NAVIGATION_TIMEOUT = 30_000
const HTTP_ERROR = 400
const NEXT_FRAME = 'new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))'
// A typed character arrives as a person types it: key down with its text, then key up.
const KEY_GAP = 15

const evaluateWith = (cdp: Cdp) => async (expression: string): Promise<unknown> => {
  const response = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })

  if (!isRecord(response)) throw new Error('Runtime.evaluate returned nothing')


  const exception = response['exceptionDetails']

  if (isRecord(exception)) {
    const thrown = exception['exception']
    const description = isRecord(thrown) ? thrown['description'] : undefined

    throw new Error(typeof description === 'string' ? description.replace(/^Error: /, '') : String(exception['text']))
  }

  const result = response['result']

  return isRecord(result) ? result['value'] : undefined
}

// The DOM node behind an expression, as the backend id autofill takes to name its anchor field.
const nodeWith = (cdp: Cdp) => async (expression: string): Promise<number | null> => {
  const response = await cdp.send('Runtime.evaluate', { expression, returnByValue: false })
  const result = isRecord(response) ? response['result'] : undefined
  const objectId = isRecord(result) ? result['objectId'] : undefined

  if (typeof objectId !== 'string') return null


  const described = await cdp.send('DOM.describeNode', { objectId })
  const node = isRecord(described) ? described['node'] : undefined
  const id = isRecord(node) ? node['backendNodeId'] : undefined

  return typeof id === 'number' ? id : null
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

const keyCodeOf = (char: string) => {
  const upper = char.toUpperCase()

  return /^[0-9A-Z]$/.test(upper) ? upper.codePointAt(0) ?? 0 : 0
}

const typeWith = (cdp: Cdp) => async (text: string) => {
  for (const char of text) {
    const code = keyCodeOf(char)

    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: char, text: char, unmodifiedText: char, windowsVirtualKeyCode: code })
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: char, windowsVirtualKeyCode: code })
    await sleep(KEY_GAP)
  }
}

const enterWith = (cdp: Cdp) => async () => {
  const spec = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }

  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', ...spec, text: '\r' })
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...spec })
}

const clickWith = (cdp: Cdp) => async (point: { x: number; y: number }) => {
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: point.x, y: point.y })
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: point.x, y: point.y, button: 'left', clickCount: 1 })
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: point.x, y: point.y, button: 'left', clickCount: 1 })
}

const isSize = (value: unknown): value is { width: number; height: number } => isRecord(value) && typeof value['width'] === 'number' && typeof value['height'] === 'number'

const screenshotWith = (cdp: Cdp, evaluate: Page['evaluate']) => async (path: string, maxHeight: number) => {
  const size = await evaluate('({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight })')

  if (!isSize(size)) throw new Error('could not read the page size')


  const clip = { x: 0, y: 0, width: size.width, height: Math.min(size.height, maxHeight), scale: 1 }
  const response = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip })
  const data = isRecord(response) ? response['data'] : undefined

  if (typeof data !== 'string') throw new Error('Page.captureScreenshot returned no image')

  writeFileSync(path, Buffer.from(data, 'base64'))
}

// The HTTP status of a document response of the top frame; null for file:// and about: pages.
export const mainDocumentStatus = (params: unknown): number | null | undefined => {
  const response = isRecord(params) ? params['response'] : undefined

  if (!isRecord(params) || params['type'] !== 'Document' || !isRecord(response)) return undefined


  return typeof response['status'] === 'number' && response['status'] > 0 ? response['status'] : null
}

const freeze = (evaluate: Page['evaluate']) =>
  evaluate(`(() => {
    if (document.getElementById('${FREEZE_ID}') !== null) return
    const style = document.createElement('style')
    style.id = '${FREEZE_ID}'
    style.textContent = ${JSON.stringify(FREEZE_CSS)}
    document.head.append(style)
  })()`)

const load = async (cdp: Cdp, url: string) => {
  const response = await cdp.send('Page.navigate', { url })
  const errorText = isRecord(response) ? response['errorText'] : undefined

  if (typeof errorText === 'string' && errorText !== '') throw new Error(`cannot open ${url}: ${errorText}`)

  // The same URL with another #fragment stays in the document and fires no load event: reload instead.
  if (isRecord(response) && typeof response['loaderId'] === 'string') return

  await cdp.send('Page.reload', { ignoreCache: true })
}

const navigateWith = (cdp: Cdp, evaluate: Page['evaluate']) => {
  const status: { last: number | null } = { last: null }

  cdp.on('Network.responseReceived', (params) => {
    const code = mainDocumentStatus(params)

    // The page's own document answers first; an iframe's document loads later and must not stand for the page.
    if (code !== undefined && status.last === null) status.last = code
  })

  // Read through a function: the listener changes the status while the navigation below awaits.
  const readStatus = () => status.last

  return async (url: string) => {
    const loaded = cdp.once('Page.loadEventFired', NAVIGATION_TIMEOUT)

    // Awaited below only when the navigation started; a browser that goes away first must not leave it unhandled.
    loaded.done.catch(() => undefined)

    status.last = null

    try {
      await load(cdp, url)
      await loaded.done
    } finally {
      loaded.cancel()
    }

    const code = readStatus()

    if (code !== null && code >= HTTP_ERROR) throw new Error(`${url} answered HTTP ${String(code)}`)

    await freeze(evaluate)
    await evaluate(`document.fonts.ready.then(() => ${NEXT_FRAME})`)
  }
}

// alert(), confirm() and "Leave site?" prompts would block every later call: accept them.
const acceptDialogs = (cdp: Cdp) =>
  cdp.on('Page.javascriptDialogOpening', () => {
    cdp.send('Page.handleJavaScriptDialog', { accept: true }).catch(() => undefined)
  })

export const openPage = async (cdp: Cdp): Promise<Page> => {
  await Promise.all(['Page.enable', 'Runtime.enable', 'DOM.enable', 'Network.enable'].map((method) => cdp.send(method)))

  acceptDialogs(cdp)
  // Injected <style> elements (the freeze, the probes) must apply under a strict style-src: this tab only.
  await cdp.send('Page.setBypassCSP', { enabled: true })

  const evaluate = evaluateWith(cdp)

  return {
    cdp,
    evaluate,
    nodeOf: nodeWith(cdp),
    navigate: navigateWith(cdp, evaluate),
    setViewport: async (width, height, mobile) => {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile })
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: mobile })
    },
    enter: enterWith(cdp),
    type: typeWith(cdp),
    paste: async (text) => {
      await cdp.send('Input.insertText', { text })
    },
    click: clickWith(cdp),
    wait: sleep,
    screenshot: screenshotWith(cdp, evaluate),
  }
}
