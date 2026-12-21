// One browser tab driven over CDP: viewport, media, navigation, real input events and screenshots.

import { writeFileSync } from 'node:fs'

import type { Cdp } from '../kit/cdp.ts'
import { isRecord } from '../kit/result.ts'

export type Page = {
  cdp: Cdp
  evaluate: (expression: string) => Promise<unknown>
  navigate: (url: string) => Promise<void>
  setViewport: (width: number, height: number) => Promise<void>
  setMedia: (colorScheme: string | null) => Promise<void>
  act: (step: Step) => Promise<void>
  settle: () => Promise<void>
  screenshot: (path: string, maxHeight: number) => Promise<void>
  reset: () => Promise<void>
}

export type Step = { click: string } | { hover: string } | { focus: string } | { press: string } | { wait: number } | { waitFor: string }

// The audit measures a still page: animations and transitions jump to their end state.
const FREEZE_ID = 'inkline-freeze'
const FREEZE_CSS = '*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition-duration:0s!important;transition-delay:0s!important;caret-color:transparent!important}'
const NAVIGATION_TIMEOUT = 30_000
const WAIT_FOR_TIMEOUT = 5_000
// Running animations get this long to finish before the page is measured anyway.
const SETTLE_CAP = 1_000

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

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

const isPoint = (value: unknown): value is { x: number; y: number } => isRecord(value) && typeof value['x'] === 'number' && typeof value['y'] === 'number'

const isSize = (value: unknown): value is { width: number; height: number } => isRecord(value) && typeof value['width'] === 'number' && typeof value['height'] === 'number'

// The first match that is on screen: a selector list can name the desktop and the phone control at once
// ("nav .skills, nav .menu-button"), and each breakpoint clicks the one it shows. A match hidden by
// display, visibility or zero size is skipped rather than clicked at the corner of the page.
const centerOf = (selector: string) => `(() => {
  const isShown = (el) => {
    const style = getComputedStyle(el)
    const rect = el.getBoundingClientRect()
    return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && el.checkVisibility()
  }
  const all = [...document.querySelectorAll(${JSON.stringify(selector)})]
  if (all.length === 0) return 'none'
  const el = all.find(isShown)
  if (el === undefined) return 'hidden'
  el.scrollIntoView({ block: 'center', inline: 'center' })
  const rect = el.getBoundingClientRect()
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
})()`

const pointAt = async (evaluate: Page['evaluate'], selector: string) => {
  const point = await evaluate(centerOf(selector))

  if (point === 'hidden') throw new Error(`every element that matches ${selector} is hidden at this breakpoint`)

  if (!isPoint(point)) throw new Error(`no element matches ${selector}`)


  return point
}

// One call that resolves as soon as the element exists: the page watches its own changes instead of being polled.
const appears = (selector: string) => `new Promise((resolve) => {
  const selector = ${JSON.stringify(selector)}
  if (document.querySelector(selector) !== null) return resolve(true)
  const observer = new MutationObserver(() => {
    if (document.querySelector(selector) === null) return
    observer.disconnect()
    clearTimeout(timer)
    resolve(true)
  })
  const timer = setTimeout(() => {
    observer.disconnect()
    resolve(false)
  }, ${String(WAIT_FOR_TIMEOUT)})
  observer.observe(document, { childList: true, subtree: true, attributes: true })
})`

const waitFor = async (evaluate: Page['evaluate'], selector: string) => {
  if ((await evaluate(appears(selector))) === true) return


  throw new Error(`waitFor: ${selector} did not appear in ${String(WAIT_FOR_TIMEOUT)} ms`)
}

// The sessions whose page is emulated as a touch phone. There Chrome turns mouse input into touches and never
// answers a mouse event, so a click is a tap and a hover does nothing, as on a real phone.
const touchSessions = new WeakSet<Cdp>()

const tap = async (cdp: Cdp, point: { x: number; y: number }) => {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

const mouse = async (cdp: Cdp, point: { x: number; y: number }, isClick: boolean) => {
  if (touchSessions.has(cdp)) {
    if (isClick) await tap(cdp, point)

    return
  }


  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point })

  if (!isClick) return

  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, ...point })
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...point })
}

const focus = async (evaluate: Page['evaluate'], selector: string) => {
  const found = await evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)})
    if (el === null) return false
    el.focus()
    return true
  })()`)

  if (found !== true) throw new Error(`no element matches ${selector}`)
}

type KeySpec = { key: string; code: string; windowsVirtualKeyCode: number; text?: string }

const NAMED_KEYS: Record<string, KeySpec> = {
  Escape: { key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 },
  Enter: { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' },
  Tab: { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 },
  Space: { key: ' ', code: 'Space', windowsVirtualKeyCode: 32, text: ' ' },
  ' ': { key: ' ', code: 'Space', windowsVirtualKeyCode: 32, text: ' ' },
  Backspace: { key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 },
  Delete: { key: 'Delete', code: 'Delete', windowsVirtualKeyCode: 46 },
  Home: { key: 'Home', code: 'Home', windowsVirtualKeyCode: 36 },
  End: { key: 'End', code: 'End', windowsVirtualKeyCode: 35 },
  PageUp: { key: 'PageUp', code: 'PageUp', windowsVirtualKeyCode: 33 },
  PageDown: { key: 'PageDown', code: 'PageDown', windowsVirtualKeyCode: 34 },
  ArrowUp: { key: 'ArrowUp', code: 'ArrowUp', windowsVirtualKeyCode: 38 },
  ArrowDown: { key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 },
  ArrowLeft: { key: 'ArrowLeft', code: 'ArrowLeft', windowsVirtualKeyCode: 37 },
  ArrowRight: { key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 },
}

const charCodeOf = (char: string) => {
  const upper = char.toUpperCase()

  if (/^[A-Z]$/.test(upper)) return `Key${upper}`

  if (/^\d$/.test(char)) return `Digit${char}`


  return ''
}

export const keySpecOf = (name: string): KeySpec => {
  const known = NAMED_KEYS[name]

  if (known !== undefined) return known

  if (name.length === 1) return { key: name, code: charCodeOf(name), windowsVirtualKeyCode: name.toUpperCase().charCodeAt(0), text: name }


  return { key: name, code: name, windowsVirtualKeyCode: 0 }
}

const press = async (cdp: Cdp, name: string) => {
  const spec = keySpecOf(name)

  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', ...spec })
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: spec.key, code: spec.code, windowsVirtualKeyCode: spec.windowsVirtualKeyCode })
}

const actWith = (cdp: Cdp, evaluate: Page['evaluate']) => async (step: Step): Promise<void> => {
  if ('click' in step) return mouse(cdp, await pointAt(evaluate, step.click), true)

  // A phone has no hover: the step does nothing there, even when its target only shows on a desktop.
  if ('hover' in step && touchSessions.has(cdp)) return undefined

  if ('hover' in step) return mouse(cdp, await pointAt(evaluate, step.hover), false)

  if ('focus' in step) return focus(evaluate, step.focus)

  if ('wait' in step) return sleep(step.wait)

  if ('waitFor' in step) return waitFor(evaluate, step.waitFor)


  return press(cdp, step.press)
}

// Fonts loaded, then the finite animations still running on the document timeline finished (capped: one may stall),
// then two frames, so the styles and layout of the last change are painted.
const SETTLE_SCRIPT = `document.fonts.ready.then(() => Promise.race([
  Promise.all(document.getAnimations()
    .filter((animation) => animation.playState === 'running' && animation.timeline === document.timeline && Number.isFinite(animation.effect?.getComputedTiming().endTime))
    .map((animation) => animation.finished.catch(() => undefined)))
    .then(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))),
  new Promise((resolve) => setTimeout(resolve, ${String(SETTLE_CAP)})),
]))`

const freeze = (evaluate: Page['evaluate']) =>
  evaluate(`(() => {
    if (document.getElementById('${FREEZE_ID}') !== null) return
    const style = document.createElement('style')
    style.id = '${FREEZE_ID}'
    style.textContent = ${JSON.stringify(FREEZE_CSS)}
    document.head.append(style)
  })()`)

// Settled once after whatever changed the page: a navigation settles, and a later settle with nothing in between is free.
const settlerOf = (evaluate: Page['evaluate']) => {
  const state = { settled: false }

  return {
    settle: async () => {
      if (state.settled) return

      await freeze(evaluate)
      await evaluate(SETTLE_SCRIPT)
      state.settled = true
    },
    unsettle: () => {
      state.settled = false
    },
  }
}

const screenshotWith = (cdp: Cdp, evaluate: Page['evaluate']) => async (path: string, maxHeight: number) => {
  const size = await evaluate('({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight })')

  if (!isSize(size)) throw new Error('could not read the page size')

  const clip = { x: 0, y: 0, width: size.width, height: Math.min(size.height, maxHeight), scale: 1 }
  // A faster PNG encoding: the same pixels in a larger file, so the report's screenshots look the same.
  const response = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, optimizeForSpeed: true, clip })
  const data = isRecord(response) ? response['data'] : undefined

  if (typeof data !== 'string') throw new Error('Page.captureScreenshot returned no image')


  writeFileSync(path, Buffer.from(data, 'base64'))
}

const HTTP_ERROR = 400

// The HTTP status of a document response of the top frame: an iframe's document must not stand for the page.
// undefined when the event is another response; null when the document has no status (file://, about:).
export const mainDocumentStatus = (params: unknown, mainFrame: string): number | null | undefined => {
  const response = isRecord(params) ? params['response'] : undefined

  if (!isRecord(params) || params['type'] !== 'Document' || params['frameId'] !== mainFrame || !isRecord(response)) return undefined


  return typeof response['status'] === 'number' && response['status'] > 0 ? response['status'] : null
}

const mainFrameOf = async (cdp: Cdp) => {
  const tree = await cdp.send('Page.getFrameTree')
  const frameTree = isRecord(tree) ? tree['frameTree'] : undefined
  const frame = isRecord(frameTree) ? frameTree['frame'] : undefined
  const id = isRecord(frame) ? frame['id'] : undefined

  if (typeof id !== 'string') throw new Error('Page.getFrameTree returned no main frame')


  return id
}

// The status of the latest main document response; file:// and about: pages have none.
const watchDocumentStatus = (cdp: Cdp, mainFrame: string) => {
  const status: { last: number | null } = { last: null }

  cdp.on('Network.responseReceived', (params) => {
    const code = mainDocumentStatus(params, mainFrame)

    if (code === undefined) return

    status.last = code
  })

  return {
    read: () => status.last,
    reset: () => {
      status.last = null
    },
  }
}

// Navigating to the URL already open, with only a different #fragment, stays in the document and fires no load event: reload instead.
const load = async (cdp: Cdp, url: string) => {
  const response = await cdp.send('Page.navigate', { url })
  const errorText = isRecord(response) ? response['errorText'] : undefined

  if (typeof errorText === 'string' && errorText !== '') throw new Error(`cannot open ${url}: ${errorText}`)

  if (isRecord(response) && typeof response['loaderId'] === 'string') return


  await cdp.send('Page.reload', { ignoreCache: true })
}

// alert(), confirm() and "Leave site?" prompts would block every later call: accept them.
const acceptDialogs = (cdp: Cdp) =>
  cdp.on('Page.javascriptDialogOpening', () => {
    cdp.send('Page.handleJavaScriptDialog', { accept: true }).catch(() => undefined)
  })

// Phones get touch input, so (hover: none) and (pointer: coarse) styles apply as on a real phone.
const PHONE_WIDTH = 600

const emulateTouch = async (cdp: Cdp, isPhone: boolean) => {
  if (isPhone) touchSessions.add(cdp)

  if (!isPhone) touchSessions.delete(cdp)

  await cdp.send('Emulation.setTouchEmulationEnabled', isPhone ? { enabled: true, maxTouchPoints: 5 } : { enabled: false })
  await cdp.send('Emulation.setEmitTouchEventsForMouse', { enabled: isPhone, configuration: 'mobile' })
}

const emulateViewport = async (cdp: Cdp, width: number, height: number) => {
  await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: width < PHONE_WIDTH })
  await emulateTouch(cdp, width < PHONE_WIDTH)
}

const emulateMedia = async (cdp: Cdp, colorScheme: string | null) => {
  const features = [{ name: 'prefers-reduced-motion', value: 'reduce' }, ...(colorScheme === null ? [] : [{ name: 'prefers-color-scheme', value: colorScheme }])]

  await cdp.send('Emulation.setEmulatedMedia', { features })
}

const enableDomains = async (cdp: Cdp) => {
  await Promise.all(['Page.enable', 'Runtime.enable', 'DOM.enable', 'Network.enable'].map((method) => cdp.send(method)))
  await cdp.send('CSS.enable')
  // Injected <style> elements (the freeze, the probes) must apply under a strict style-src: this tab only.
  await cdp.send('Page.setBypassCSP', { enabled: true })
}

export const openPage = async (cdp: Cdp): Promise<Page> => {
  await enableDomains(cdp)
  acceptDialogs(cdp)

  const evaluate = evaluateWith(cdp)
  const act = actWith(cdp, evaluate)
  const { settle, unsettle } = settlerOf(evaluate)
  const status = watchDocumentStatus(cdp, await mainFrameOf(cdp))

  const navigate = async (url: string) => {
    const loaded = cdp.once('Page.loadEventFired', NAVIGATION_TIMEOUT)

    status.reset()
    unsettle()

    try {
      await load(cdp, url)
      await loaded.done
    } finally {
      loaded.cancel()
    }

    const code = status.read()

    // A login redirect still loads; an error page is not the screen being audited.
    if (code !== null && code >= HTTP_ERROR) throw new Error(`${url} answered HTTP ${String(code)}`)


    await settle()
  }

  return {
    cdp,
    evaluate,
    navigate,
    setViewport: async (width, height) => {
      unsettle()
      await emulateViewport(cdp, width, height)
    },
    setMedia: async (colorScheme) => {
      unsettle()
      await emulateMedia(cdp, colorScheme)
    },
    act: async (step) => {
      unsettle()
      await act(step)
    },
    settle,
    screenshot: screenshotWith(cdp, evaluate),
    reset: async () => {
      unsettle()
      await evaluate(`document.getElementById('${FREEZE_ID}')?.remove()`)
      await cdp.send('Emulation.clearDeviceMetricsOverride')
      await emulateTouch(cdp, false)
      await cdp.send('Emulation.setEmulatedMedia', { features: [] })
      await cdp.send('Page.setBypassCSP', { enabled: false })
    },
  }
}
