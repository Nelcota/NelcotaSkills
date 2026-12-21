// One browser tab driven over CDP: viewport, navigation, real key presses, area captures and screenshots.

import { writeFileSync } from 'node:fs'

import type { Box } from '../probe/types.ts'
import type { Cdp } from '../kit/cdp.ts'
import { isRecord } from '../kit/result.ts'

export type Page = {
  cdp: Cdp
  evaluate: (expression: string) => Promise<unknown>
  objectOf: (expression: string) => Promise<string | null>
  navigate: (url: string) => Promise<void>
  url: () => Promise<string>
  setViewport: (width: number, height: number) => Promise<void>
  press: (key: KeyName) => Promise<void>
  frame: () => Promise<void>
  capture: (clip: Box) => Promise<string>
  screenshot: (path: string, maxHeight: number) => Promise<void>
  reset: () => Promise<void>
}

export type KeyName = 'Tab' | 'ShiftTab' | 'Enter' | 'Space' | 'Escape' | 'ArrowDown'

// Chrome acts on a key (moves focus, presses a button, closes a dialog) from its virtual key code and text.
// modifiers: 8 is Shift in CDP's bit mask.
const KEYS: Record<KeyName, { key: string; code: string; windowsVirtualKeyCode: number; text?: string; modifiers?: number }> = {
  Tab: { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 },
  ShiftTab: { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: 8 },
  Enter: { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' },
  Space: { key: ' ', code: 'Space', windowsVirtualKeyCode: 32, text: ' ' },
  Escape: { key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 },
  ArrowDown: { key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 },
}

// The audit looks at a still page: transitions and animations jump to their end, so a ring is drawn at once.
const FREEZE_ID = 'nelcota-focus-freeze'
const FREEZE_CSS = '*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition-duration:0s!important;transition-delay:0s!important;caret-color:transparent!important;scroll-behavior:auto!important}'
const NAVIGATION_TIMEOUT = 30_000
const HTTP_ERROR = 400
const NEXT_FRAME = 'new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))'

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

const objectWith = (cdp: Cdp) => async (expression: string): Promise<string | null> => {
  const response = await cdp.send('Runtime.evaluate', { expression, returnByValue: false })
  const result = isRecord(response) ? response['result'] : undefined
  const objectId = isRecord(result) ? result['objectId'] : undefined

  return typeof objectId === 'string' ? objectId : null
}

const pressWith = (cdp: Cdp) => async (name: KeyName) => {
  const spec = KEYS[name]

  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', ...spec })
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: spec.key, code: spec.code, windowsVirtualKeyCode: spec.windowsVirtualKeyCode, modifiers: spec.modifiers ?? 0 })
}

const captureWith = (cdp: Cdp) => async (clip: Box) => {
  const response = await cdp.send('Page.captureScreenshot', { format: 'png', clip: { x: clip.x, y: clip.y, width: clip.w, height: clip.h, scale: 1 } })
  const data = isRecord(response) ? response['data'] : undefined

  if (typeof data !== 'string') throw new Error('Page.captureScreenshot returned no image')


  return data
}

const isSize = (value: unknown): value is { width: number; height: number } => isRecord(value) && typeof value['width'] === 'number' && typeof value['height'] === 'number'

const screenshotWith = (cdp: Cdp, evaluate: Page['evaluate']) => async (path: string, maxHeight: number) => {
  const size = await evaluate('({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight })')

  if (!isSize(size)) throw new Error('could not read the page size')


  const clip = { x: 0, y: 0, width: size.width, height: Math.min(size.height, maxHeight), scale: 1 }
  const response = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, optimizeForSpeed: true, clip })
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
  await Promise.all(['Page.enable', 'Runtime.enable', 'DOM.enable', 'Network.enable', 'Accessibility.enable'].map((method) => cdp.send(method)))

  acceptDialogs(cdp)
  // The freeze is a <style> element: a strict style-src would block it, and smooth scrolling and running animations
  // would read as focus out of view. The bypass holds for this tab only, for the length of the audit.
  await cdp.send('Page.setBypassCSP', { enabled: true })

  const evaluate = evaluateWith(cdp)

  return {
    cdp,
    evaluate,
    objectOf: objectWith(cdp),
    navigate: navigateWith(cdp, evaluate),
    url: async () => String(await evaluate('location.href')),
    setViewport: async (width, height) => {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: false })
    },
    press: pressWith(cdp),
    frame: async () => {
      await evaluate(NEXT_FRAME)
    },
    capture: captureWith(cdp),
    screenshot: screenshotWith(cdp, evaluate),
    reset: async () => {
      await evaluate(`document.getElementById('${FREEZE_ID}')?.remove(); globalThis.__focus?.clear()`)
      await cdp.send('Emulation.clearDeviceMetricsOverride')
      await cdp.send('Page.setBypassCSP', { enabled: false })
    },
  }
}
