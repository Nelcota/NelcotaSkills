// One browser tab driven over CDP: viewport, color scheme, navigation, captures of the screen and screenshots.

import { writeFileSync } from 'node:fs'

import type { Cdp } from '../kit/cdp.ts'
import { createLoader, FONTS_READY } from '../kit/load.ts'
import { isRecord } from '../kit/result.ts'

export type Scheme = 'light' | 'dark'

export type Page = {
  cdp: Cdp
  evaluate: (expression: string) => Promise<unknown>
  objectOf: (expression: string) => Promise<string | null>
  navigate: (url: string) => Promise<void>
  setViewport: (width: number, height: number) => Promise<void>
  setScheme: (scheme: Scheme) => Promise<void>
  setPrint: () => Promise<void>
  frame: () => Promise<void>
  capture: () => Promise<Buffer>
  screenshot: (path: string, maxHeight: number) => Promise<void>
  reset: () => Promise<void>
}

// The audit looks at a still page: transitions and animations jump to their end, the caret is hidden.
const FREEZE_ID = 'nelcota-contrast-freeze'
const FREEZE_CSS = '*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition-duration:0s!important;transition-delay:0s!important;caret-color:transparent!important;scroll-behavior:auto!important}'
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

const imageOf = (response: unknown) => {
  const data = isRecord(response) ? response['data'] : undefined

  if (typeof data !== 'string') throw new Error('Page.captureScreenshot returned no image')


  return Buffer.from(data, 'base64')
}

// What is on screen now, one image pixel per CSS pixel.
const captureWith = (cdp: Cdp) => async () => imageOf(await cdp.send('Page.captureScreenshot', { format: 'png' }))

const isSize = (value: unknown): value is { width: number; height: number } => isRecord(value) && typeof value['width'] === 'number' && typeof value['height'] === 'number'

const screenshotWith = (cdp: Cdp, evaluate: Page['evaluate']) => async (path: string, maxHeight: number) => {
  const size = await evaluate('({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight })')

  if (!isSize(size)) throw new Error('could not read the page size')


  const clip = { x: 0, y: 0, width: size.width, height: Math.min(size.height, maxHeight), scale: 1 }

  writeFileSync(path, imageOf(await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip })))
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
  if (isRecord(response) && typeof response['loaderId'] === 'string') return true

  await cdp.send('Page.reload', { ignoreCache: true })

  return true
}

const navigateWith = (cdp: Cdp, evaluate: Page['evaluate']) => {
  const status: { last: number | null } = { last: null }
  const loader = createLoader(cdp)

  cdp.on('Network.responseReceived', (params) => {
    const code = mainDocumentStatus(params)

    if (code !== undefined && status.last === null) status.last = code
  })

  const readStatus = () => status.last

  return async (url: string) => {
    status.last = null

    await loader.open(url, () => load(cdp, url))

    const code = readStatus()

    if (code !== null && code >= HTTP_ERROR) throw new Error(`${url} answered HTTP ${String(code)}`)

    await loader.settle()
    await freeze(evaluate)
    await evaluate(`${FONTS_READY}.then(() => ${NEXT_FRAME})`)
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
  // The bare capture and the freeze are <style> elements: a strict style-src would block them, and every text would
  // read as covered. The bypass holds for this tab only, for the length of the audit.
  await cdp.send('Page.setBypassCSP', { enabled: true })

  const evaluate = evaluateWith(cdp)

  return {
    cdp,
    evaluate,
    objectOf: objectWith(cdp),
    navigate: navigateWith(cdp, evaluate),
    setViewport: async (width, height) => {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
    },
    setScheme: async (scheme) => {
      await cdp.send('Emulation.setEmulatedMedia', { media: '', features: [{ name: 'prefers-color-scheme', value: scheme }] })
    },
    // Browsers print with the light scheme, whatever the system asks for.
    setPrint: async () => {
      await cdp.send('Emulation.setEmulatedMedia', { media: 'print', features: [{ name: 'prefers-color-scheme', value: 'light' }] })
    },
    frame: async () => {
      await evaluate(NEXT_FRAME)
    },
    capture: captureWith(cdp),
    screenshot: screenshotWith(cdp, evaluate),
    reset: async () => {
      await evaluate(`document.getElementById('${FREEZE_ID}')?.remove(); globalThis.__contrast?.unbare(); globalThis.__contrast?.unsolo(); globalThis.__contrast?.clear()`)
      await cdp.send('Emulation.clearDeviceMetricsOverride')
      await cdp.send('Emulation.setEmulatedMedia', { media: '', features: [] })
      await cdp.send('Page.setBypassCSP', { enabled: false })
    },
  }
}
