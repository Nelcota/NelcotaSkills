// Zero-dependency CDP-backed Browser, Context and Page used by measure.ts.

import { writeFileSync } from 'node:fs'

import { pressAimed, type Point } from './kit/aim.ts'
import { connectCdp, type Cdp } from './kit/cdp.ts'
import { createLoader } from './kit/load.ts'
import { isRecord } from './kit/result.ts'
import { launchBrowser } from './kit/browser.ts'
import { dispatchKeyPress } from './measure-keys.ts'

export type ContextSettings = {
  viewport: { width: number; height: number }
  bypassCSP?: boolean
  reducedMotion?: 'reduce'
  isMobile?: boolean
  hasTouch?: boolean
  deviceScaleFactor?: number
}

export type PageEvent = { type: () => string; text: () => string; message: string }

export type Page = {
  goto: (url: string, settings: { waitUntil: 'load' }) => Promise<unknown>
  reload: (settings: { waitUntil: 'load' }) => Promise<unknown>
  mouse: { move: (x: number, y: number) => Promise<void>; click: (x: number, y: number) => Promise<void>; press: (aim: () => Promise<Point | null>) => Promise<void> }
  keyboard: { press: (key: string) => Promise<void> }
  addInitScript: <A>(fn: (arg: A) => void, arg: A) => Promise<void>
  addStyleTag: (tag: { content: string }) => Promise<unknown>
  addScriptTag: (tag: { content: string }) => Promise<unknown>
  evaluate: <A>(fn: (arg: A) => unknown, arg: A) => Promise<unknown>
  waitForTimeout: (ms: number) => Promise<void>
  screenshot: (shot: { path: string; animations: 'disabled'; caret: 'hide' }) => Promise<unknown>
  on: (event: 'pageerror' | 'console', handler: (value: PageEvent) => void) => void
}

export type Context = { newPage: () => Promise<Page>; close: () => Promise<void> }
export type Browser = { newContext: (settings: ContextSettings) => Promise<Context>; close: () => Promise<void> }

const SHOT_FREEZE_ID = '__sb-shot-freeze'
const SHOT_FREEZE_CSS =
  '*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition-duration:0s!important;transition-delay:0s!important;caret-color:transparent!important}'

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

const evalExpression = async (cdp: Cdp, expression: string): Promise<unknown> => {
  const response = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })

  if (!isRecord(response)) throw new Error('Runtime.evaluate returned nothing')

  const details = response['exceptionDetails']

  if (isRecord(details)) {
    const thrown = details['exception']
    const desc = isRecord(thrown) ? thrown['description'] : undefined

    throw new Error(typeof desc === 'string' ? desc.replace(/^Error: /, '') : String(details['text']))
  }

  const result = response['result']

  return isRecord(result) ? result['value'] : undefined
}

const formatConsoleArg = (arg: unknown) => {
  if (!isRecord(arg)) return typeof arg === 'string' ? arg : JSON.stringify(arg)

  if (typeof arg['value'] === 'string') return arg['value']

  if (typeof arg['description'] === 'string') return arg['description']

  if (arg['value'] !== undefined) return JSON.stringify(arg['value'])

  return typeof arg['type'] === 'string' ? arg['type'] : ''
}

// Without <link rel="icon"> a full Chrome asks for /favicon.ico on its own: a miss there is not the page's error.
export const isFaviconMiss = (entry: Record<string, unknown>) => {
  const url = entry['url']

  if (entry['source'] !== 'network' || typeof url !== 'string' || !URL.canParse(url)) return false

  return new URL(url).pathname === '/favicon.ico'
}

const wireErrorEvents = (cdp: Cdp, handlers: Map<'pageerror' | 'console', ((event: PageEvent) => void)[]>) => {
  const emit = (kind: 'pageerror' | 'console', event: PageEvent) => {
    for (const handler of handlers.get(kind) ?? []) handler(event)
  }

  cdp.on('Runtime.exceptionThrown', (params) => {
    const details = isRecord(params) ? params['exceptionDetails'] : undefined
    const thrown = isRecord(details) ? details['exception'] : undefined
    const message = isRecord(thrown) && typeof thrown['description'] === 'string' ? thrown['description'] : String(isRecord(details) ? details['text'] : 'page error')

    emit('pageerror', { type: () => 'error', text: () => message, message })
  })

  cdp.on('Runtime.consoleAPICalled', (params) => {
    if (!isRecord(params) || typeof params['type'] !== 'string') return

    const args = Array.isArray(params['args']) ? params['args'] : []
    const text = args.map(formatConsoleArg).join(' ')
    const level = params['type']

    emit('console', { type: () => level, text: () => text, message: text })
  })

  cdp.on('Log.entryAdded', (params) => {
    const entry = isRecord(params) ? params['entry'] : undefined

    if (!isRecord(entry) || entry['level'] !== 'error' || isFaviconMiss(entry)) return

    const text = typeof entry['text'] === 'string' ? entry['text'] : 'browser log error'

    emit('console', { type: () => 'error', text: () => text, message: text })
  })
}

const applyEmulation = async (cdp: Cdp, settings: ContextSettings) => {
  const { width, height } = settings.viewport
  const isMobile = settings.isMobile === true
  const hasTouch = settings.hasTouch === true

  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: settings.deviceScaleFactor ?? 1,
    mobile: isMobile,
  })

  if (hasTouch) await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })

  if (settings.reducedMotion === 'reduce') {
    await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
  }
}

// The two ways the measure moves the page, each ending when what it shows can be measured.
const navigatorOf = (cdp: Cdp) => {
  const loader = createLoader(cdp)

  const navigate = async (url: string) => {
    await loader.open(url, async () => {
      const response = await cdp.send('Page.navigate', { url })
      const errorText = isRecord(response) ? response['errorText'] : undefined

      if (typeof errorText === 'string' && errorText !== '') throw new Error(`cannot open ${url}: ${errorText}`)


      return isRecord(response) && typeof response['loaderId'] === 'string'
    })
    await loader.settle()
  }

  const reload = async () => {
    await loader.open('the page, reloaded,', async () => {
      await cdp.send('Page.reload', {})

      return true
    })
    await loader.settle()
  }

  return { navigate, reload }
}

const captureShot = async (cdp: Cdp, path: string) => {
  const installFreeze = `(() => {
    const style = document.createElement('style')
    style.id = ${JSON.stringify(SHOT_FREEZE_ID)}
    style.textContent = ${JSON.stringify(SHOT_FREEZE_CSS)}
    document.head.append(style)
    return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
  })()`

  await evalExpression(cdp, installFreeze)

  try {
    const response = await cdp.send('Page.captureScreenshot', { format: 'png' })
    const data = isRecord(response) ? response['data'] : undefined

    if (typeof data !== 'string') throw new Error('Page.captureScreenshot returned no image')

    writeFileSync(path, Buffer.from(data, 'base64'))
  } finally {
    await evalExpression(cdp, `document.getElementById(${JSON.stringify(SHOT_FREEZE_ID)})?.remove()`).catch(() => undefined)
  }
}

const clickAt = async (cdp: Cdp, { x, y }: Point) => {
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, x, y })
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, x, y })
}

const createPage = async (cdp: Cdp, settings: ContextSettings): Promise<Page> => {
  await Promise.all([cdp.send('Page.enable'), cdp.send('Runtime.enable'), cdp.send('Log.enable'), cdp.send('Network.enable'), cdp.send('Page.bringToFront')])

  if (settings.bypassCSP === true) await cdp.send('Page.setBypassCSP', { enabled: true })

  await applyEmulation(cdp, settings)

  const handlers = new Map<'pageerror' | 'console', ((event: PageEvent) => void)[]>()
  wireErrorEvents(cdp, handlers)

  cdp.on('Page.javascriptDialogOpening', () => {
    void cdp.send('Page.handleJavaScriptDialog', { accept: true }).catch(() => undefined)
  })

  const navigator = navigatorOf(cdp)

  return {
    goto: navigator.navigate,
    reload: navigator.reload,
    mouse: {
      move: async (x, y) => {
        await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
      },
      click: (x, y) => clickAt(cdp, { x, y }),
      press: (aim) => pressAimed((expression) => evalExpression(cdp, expression), aim, (point) => clickAt(cdp, point)),
    },
    keyboard: { press: (key) => dispatchKeyPress(cdp, key) },
    addInitScript: async (fn, arg) => {
      await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `(${fn.toString()})(${JSON.stringify(arg)})` })
    },
    addStyleTag: ({ content }) =>
      evalExpression(
        cdp,
        `(() => { const s = document.createElement('style'); s.textContent = ${JSON.stringify(content)}; document.head.append(s) })()`,
      ),
    addScriptTag: ({ content }) => evalExpression(cdp, content),
    evaluate: (fn, arg) => evalExpression(cdp, `(${fn.toString()})(${JSON.stringify(arg)})`),
    waitForTimeout: sleep,
    screenshot: ({ path }) => captureShot(cdp, path),
    on: (event, handler) => {
      handlers.set(event, [...(handlers.get(event) ?? []), handler])
    },
  }
}

const readId = (response: unknown, key: string) => {
  const value = isRecord(response) ? response[key] : undefined

  if (typeof value !== 'string') throw new Error(`CDP response missing ${key}`)

  return value
}

export const openBrowser = async (executable: string): Promise<Browser> => {
  const chrome = await launchBrowser(executable, 'nelcota-sidebar-')

  try {
    const root = await connectCdp(chrome.wsUrl)

    return {
      newContext: async (settings) => {
        const created = await root.send('Target.createBrowserContext', { disposeOnDetach: true })
        const browserContextId = readId(created, 'browserContextId')

        return {
          newPage: async () => {
            const target = await root.send('Target.createTarget', { url: 'about:blank', browserContextId })
            const targetId = readId(target, 'targetId')
            const attached = await root.send('Target.attachToTarget', { targetId, flatten: true })
            const sessionId = readId(attached, 'sessionId')

            return createPage(root.session(sessionId), settings)
          },
          close: async () => {
            await root.send('Target.disposeBrowserContext', { browserContextId }).catch(() => undefined)
          },
        }
      },
      close: async () => {
        await root.send('Browser.close').catch(() => undefined)
        root.close()
        await chrome.close()
      },
    }
  } catch (error) {
    await chrome.close()

    throw error
  }
}
