// One browser tab driven over CDP: viewport, navigation until the network is quiet, real input and screenshots.

import { writeFileSync } from 'node:fs'

import type { Cdp } from '../kit/cdp.ts'
import { createLoader, FONTS_READY } from '../kit/load.ts'
import { isRecord } from '../kit/result.ts'
import { keyEvents } from './keys.ts'

export type Point = { x: number; y: number }

export type Step = { click: string } | { hover: string } | { focus: string } | { press: string } | { wait: number } | { waitFor: string }

export type Page = {
  cdp: Cdp
  evaluate: (expression: string) => Promise<unknown>
  navigate: (url: string) => Promise<void>
  setViewport: (width: number, height: number) => Promise<void>
  // Cold: the next loads skip the HTTP cache, as a first visit does. Warm: they may use it.
  setCold: (isCold: boolean) => Promise<void>
  act: (step: Step) => Promise<void>
  click: (point: Point, clickCount?: number) => Promise<void>
  press: (key: string) => Promise<void>
  idle: () => Promise<void>
  screenshot: (path: string, maxHeight: number) => Promise<void>
  url: () => Promise<string>
}

// The audit measures a still page: animations and transitions jump to their end state.
const FREEZE_ID = 'nelcota-chaos-freeze'
const FREEZE_CSS = '*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition-duration:0s!important;transition-delay:0s!important;caret-color:transparent!important}'
const WAIT_FOR_TIMEOUT = 5000
const POLL_INTERVAL = 100
// The network counts as idle after this long with no request in flight; a page that polls forever stops at IDLE_MAX.
const IDLE_QUIET = 500
const IDLE_MAX = 12_000
const SETTLE_DELAY = 150
const HTTP_ERROR = 400
// Below this width the page gets touch input and a phone's viewport, so (pointer: coarse) styles apply.
export const TOUCH_WIDTH = 768
const PHONE_WIDTH = 600

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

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

const isPoint = (value: unknown): value is Point => isRecord(value) && typeof value['x'] === 'number' && typeof value['y'] === 'number'

const isSize = (value: unknown): value is { width: number; height: number } => isRecord(value) && typeof value['width'] === 'number' && typeof value['height'] === 'number'

const centerScript = (selector: string) => `(() => {
  const el = document.querySelector(${JSON.stringify(selector)})
  if (el === null) return null
  el.scrollIntoView({ block: 'center', inline: 'center' })
  const rect = el.getBoundingClientRect()
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
})()`

export const pointOf = async (evaluate: Page['evaluate'], selector: string) => {
  const point = await evaluate(centerScript(selector))

  return isPoint(point) ? point : null
}

const waitFor = async (evaluate: Page['evaluate'], selector: string) => {
  for (let waited = 0; waited < WAIT_FOR_TIMEOUT; waited += POLL_INTERVAL) {
    if ((await evaluate(`document.querySelector(${JSON.stringify(selector)}) !== null`)) === true) return

    await sleep(POLL_INTERVAL)
  }

  throw new Error(`waitFor: ${selector} did not appear in ${String(WAIT_FOR_TIMEOUT)} ms`)
}

// On a phone a page wider than the screen widens the layout viewport: element boxes are in it, input lands on the
// visual viewport, which can be scrolled and zoomed inside it.
const VISUAL_VIEWPORT = '(() => { const v = globalThis.visualViewport; return v === null ? null : { x: v.offsetLeft, y: v.offsetTop, scale: v.scale } })()'

const isVisual = (value: unknown): value is Point & { scale: number } => isPoint(value) && 'scale' in value && typeof value.scale === 'number'

const toScreen = async (evaluate: Page['evaluate'], point: Point): Promise<Point> => {
  const visual = await evaluate(VISUAL_VIEWPORT)

  if (!isVisual(visual)) return point


  return { x: (point.x - visual.x) * visual.scale, y: (point.y - visual.y) * visual.scale }
}

const clickWith = (cdp: Cdp, evaluate: Page['evaluate']) => async (point: Point, clickCount = 1) => {
  const at = await toScreen(evaluate, point)

  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...at })
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount, ...at })
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount, ...at })
}

const pressWith = (cdp: Cdp) => async (key: string) => {
  for (const event of keyEvents(key)) await cdp.send('Input.dispatchKeyEvent', event)
}

const required = async (evaluate: Page['evaluate'], selector: string) => {
  const point = await pointOf(evaluate, selector)

  if (point === null) throw new Error(`no element matches ${selector}`)


  return point
}

const hover = async (cdp: Cdp, evaluate: Page['evaluate'], point: Point) => {
  const at = await toScreen(evaluate, point)

  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...at })
}

const focus = async (evaluate: Page['evaluate'], selector: string) => {
  await required(evaluate, selector)
  await evaluate(`document.querySelector(${JSON.stringify(selector)})?.focus()`)
}

const actWith = (cdp: Cdp, evaluate: Page['evaluate']) => async (step: Step): Promise<void> => {
  if ('click' in step) return clickWith(cdp, evaluate)(await required(evaluate, step.click))

  if ('hover' in step) return hover(cdp, evaluate, await required(evaluate, step.hover))

  if ('focus' in step) return focus(evaluate, step.focus)

  if ('wait' in step) return sleep(step.wait)

  if ('waitFor' in step) return waitFor(evaluate, step.waitFor)


  return pressWith(cdp)(step.press)
}

// Requests in flight, from the page's own network events. Server-sent event streams never end, so they are left out.
const watchRequests = (cdp: Cdp) => {
  const inflight = new Set<string>()

  const done = (params: unknown) => {
    if (isRecord(params) && typeof params['requestId'] === 'string') inflight.delete(params['requestId'])
  }

  cdp.on('Network.requestWillBeSent', (params) => {
    if (isRecord(params) && typeof params['requestId'] === 'string' && params['type'] !== 'EventSource') inflight.add(params['requestId'])
  })
  cdp.on('Network.loadingFinished', done)
  cdp.on('Network.loadingFailed', done)

  return {
    clear: () => inflight.clear(),
    idle: async () => {
      let quiet = 0

      for (let waited = 0; waited < IDLE_MAX && quiet < IDLE_QUIET; waited += POLL_INTERVAL) {
        await sleep(POLL_INTERVAL)
        quiet = inflight.size === 0 ? quiet + POLL_INTERVAL : 0
      }
    },
  }
}

// A document response and the navigation it belongs to; about: pages have no status.
const documentStatusOf = (params: unknown) => {
  const response = isRecord(params) ? params['response'] : undefined

  if (!isRecord(params) || params['type'] !== 'Document' || typeof params['loaderId'] !== 'string' || !isRecord(response)) return null


  const status = response['status']

  return typeof status === 'number' && status > 0 ? { loaderId: params['loaderId'], status } : null
}

// Document statuses by navigation: iframes load documents too, so only the main frame's navigation is read.
const watchDocumentStatus = (cdp: Cdp) => {
  const statuses = new Map<string, number>()

  cdp.on('Network.responseReceived', (params) => {
    const found = documentStatusOf(params)

    if (found !== null) statuses.set(found.loaderId, found.status)
  })

  return {
    read: (loaderId: string) => statuses.get(loaderId) ?? null,
    reset: () => statuses.clear(),
  }
}

// Starts a navigation and returns its loader; none for a same-document one (a hash), which fires no load event.
const startNavigation = async (cdp: Cdp, url: string) => {
  const response = await cdp.send('Page.navigate', { url })
  const errorText = isRecord(response) ? response['errorText'] : undefined
  const loaderId = isRecord(response) ? response['loaderId'] : undefined

  if (typeof errorText === 'string' && errorText !== '') throw new Error(`cannot open ${url}: ${errorText}`)


  return typeof loaderId === 'string' ? loaderId : null
}

const freeze = (evaluate: Page['evaluate']) =>
  evaluate(`(() => {
    if (document.getElementById('${FREEZE_ID}') !== null) return
    const style = document.createElement('style')
    style.id = '${FREEZE_ID}'
    style.textContent = ${JSON.stringify(FREEZE_CSS)}
    ;(document.head ?? document.documentElement).append(style)
  })()`)

const screenshotWith = (cdp: Cdp, evaluate: Page['evaluate']) => async (path: string, maxHeight: number) => {
  const size = await evaluate('({ width: Math.max(document.documentElement.scrollWidth, innerWidth, 1), height: Math.max(document.documentElement.scrollHeight, innerHeight, 1) })')

  if (!isSize(size)) throw new Error('could not read the page size')


  const clip = { x: 0, y: 0, width: size.width, height: Math.min(size.height, Math.max(maxHeight, 1)), scale: 1 }
  const response = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip })
  const data = isRecord(response) ? response['data'] : undefined

  if (typeof data !== 'string') throw new Error('Page.captureScreenshot returned no image')


  writeFileSync(path, Buffer.from(data, 'base64'))
}

// alert(), confirm() and "Leave site?" prompts would block every later call: dismiss them.
const dismissDialogs = (cdp: Cdp) =>
  cdp.on('Page.javascriptDialogOpening', () => {
    cdp.send('Page.handleJavaScriptDialog', { accept: false }).catch(() => undefined)
  })

// Navigates and waits for the load event, which a same-document navigation never fires.
const documentLoader = (cdp: Cdp) => {
  const loader = createLoader(cdp)

  return async (url: string) => {
    const started: { loaderId: string | null } = { loaderId: null }

    await loader.open(url, async () => {
      started.loaderId = await startNavigation(cdp, url)

      return started.loaderId !== null
    })

    return started.loaderId
  }
}

const navigateWith = (cdp: Cdp, evaluate: Page['evaluate'], requests: ReturnType<typeof watchRequests>) => {
  const status = watchDocumentStatus(cdp)
  const loadDocument = documentLoader(cdp)

  return async (url: string) => {
    status.reset()
    requests.clear()

    const loaderId = await loadDocument(url)
    const code = loaderId === null ? null : status.read(loaderId)

    if (code !== null && code >= HTTP_ERROR) throw new Error(`${url} answered HTTP ${String(code)}`)

    await requests.idle()
    await freeze(evaluate)
    await evaluate(`${FONTS_READY}.then(() => new Promise((resolve) => setTimeout(resolve, ${String(SETTLE_DELAY)})))`)
  }
}

export const openPage = async (cdp: Cdp): Promise<Page> => {
  await Promise.all(['Page.enable', 'Runtime.enable', 'DOM.enable', 'Network.enable'].map((method) => cdp.send(method)))
  await cdp.send('CSS.enable')
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
  await cdp.send('Network.setBypassServiceWorker', { bypass: true })
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
  dismissDialogs(cdp)
  // Injected <style> elements (the freeze, the probes) must apply under a strict style-src: this tab only.
  await cdp.send('Page.setBypassCSP', { enabled: true })

  const evaluate = evaluateWith(cdp)
  const requests = watchRequests(cdp)
  const cache = { isCold: true }

  return {
    cdp,
    evaluate,
    navigate: navigateWith(cdp, evaluate, requests),
    setViewport: async (width, height) => {
      const nextWidth = Math.ceil(width)
      const nextHeight = Math.ceil(height)

      await cdp.send('Emulation.setDeviceMetricsOverride', { width: nextWidth, height: nextHeight, deviceScaleFactor: 2, mobile: nextWidth < PHONE_WIDTH })
      await cdp.send('Emulation.setTouchEmulationEnabled', nextWidth < TOUCH_WIDTH ? { enabled: true, maxTouchPoints: 5 } : { enabled: false })
    },
    setCold: async (isCold) => {
      if (cache.isCold !== isCold) await cdp.send('Network.setCacheDisabled', { cacheDisabled: isCold })

      cache.isCold = isCold
    },
    act: actWith(cdp, evaluate),
    click: clickWith(cdp, evaluate),
    press: pressWith(cdp),
    idle: requests.idle,
    screenshot: screenshotWith(cdp, evaluate),
    url: async () => String(await evaluate('location.href')),
  }
}
