// One clean tab: real clicks and keys, the history a person has, what the screen shows, and the errors it throws.

import type { Cdp } from '../kit/cdp.ts'
import { isRecord } from '../kit/result.ts'
import type { Step } from './args.ts'

export type Shown = { url: string; controls: string[]; lines: string[]; scroll: number }

export type Size = { width: number; height: number; mobile: boolean }

export type Tab = Awaited<ReturnType<typeof openTab>>

export const DESKTOP: Size = { width: 1280, height: 800, mobile: false }
export const PHONE: Size = { width: 390, height: 844, mobile: true }

const LOAD_TIMEOUT = 30_000
const POLL = 100
const STILL = 4
const POLLS = 60
const HTTP_ERROR = 400
const SETTLE = 300

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

// The controls and the text a person sees, in one order, so two reads compare line by line.
const READ = `(() => {
  const nameOf = (element) => element.id || element.name || element.getAttribute('aria-label') || element.innerText.trim()
  const shown = (element) => element.checkVisibility()
  const fields = [...document.querySelectorAll('input, select, textarea')].filter((element) => shown(element) && !['hidden', 'password', 'submit', 'button'].includes(element.type))
  const states = [...document.querySelectorAll('[aria-selected], [aria-pressed], [aria-current]')].filter(shown)
  return {
    url: location.href,
    scroll: Math.round(scrollY),
    controls: [
      ...fields.map((element) => nameOf(element) + ' = ' + (['checkbox', 'radio'].includes(element.type) ? String(element.checked) : element.value)),
      ...states.map((element) => nameOf(element) + ' = ' + ['aria-selected', 'aria-pressed', 'aria-current'].map((name) => element.getAttribute(name) ?? '').join('')),
    ],
    lines: (document.body?.innerText ?? '').split('\\n').map((line) => line.trim()).filter((line) => line !== ''),
  }
})()`

const isShown = (value: unknown): value is Shown =>
  isRecord(value) && typeof value['url'] === 'string' && typeof value['scroll'] === 'number' && Array.isArray(value['controls']) && Array.isArray(value['lines'])

const evaluateWith = (cdp: Cdp) => async (expression: string): Promise<unknown> => {
  const response = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  const exception = isRecord(response) ? response['exceptionDetails'] : undefined
  const result = isRecord(response) ? response['result'] : undefined

  if (isRecord(exception)) throw new Error(`the page refused a read: ${String(exception['text'])}`)


  return isRecord(result) ? result['value'] : undefined
}

const messageOf = (params: unknown) => {
  const details = isRecord(params) ? params['exceptionDetails'] : undefined
  const thrown = isRecord(details) ? details['exception'] : undefined
  const text = isRecord(thrown) ? thrown['description'] : undefined

  return (typeof text === 'string' ? text : String(isRecord(details) ? details['text'] : 'unknown')).split('\n')[0] ?? ''
}

const listen = (cdp: Cdp) => {
  const heard: { errors: string[]; status: number } = { errors: [], status: 0 }

  cdp.on('Runtime.exceptionThrown', (params) => heard.errors.push(messageOf(params)))
  cdp.on('Page.javascriptDialogOpening', () => {
    cdp.send('Page.handleJavaScriptDialog', { accept: true }).catch(() => undefined)
  })
  cdp.on('Network.responseReceived', (params) => {
    const response = isRecord(params) && params['type'] === 'Document' ? params['response'] : undefined

    if (isRecord(response)) heard.status = Number(response['status'])
  })

  return heard
}

type Entry = { id: number; url: string }

const isEntry = (value: unknown): value is Entry => isRecord(value) && typeof value['id'] === 'number' && typeof value['url'] === 'string'

const historyOf = async (cdp: Cdp) => {
  const value = await cdp.send('Page.getNavigationHistory')
  const entries = isRecord(value) && Array.isArray(value['entries']) ? value['entries'].filter(isEntry) : []
  const index = isRecord(value) ? Number(value['currentIndex']) : 0

  return { index, entries }
}

// The last visible match: the item farthest down the list is the one that shows whether the place was kept.
const pointOf = (selector: string, which: 'first' | 'last') => `(() => {
  const all = [...document.querySelectorAll(${JSON.stringify(selector)})].filter((element) => element.checkVisibility())
  const element = all.at(${which === 'first' ? '0' : '-1'})
  if (!element) return null
  element.scrollIntoView({ block: 'center', behavior: 'instant' })
  const box = element.getBoundingClientRect()
  return [box.x + box.width / 2, box.y + box.height / 2]
})()`

// A drawer slid out of the screen is still rendered: only its place says it is closed.
const ON_SCREEN = `(selector) => [...document.querySelectorAll(selector)].some((element) => {
  const box = element.getBoundingClientRect()
  return element.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && box.width > 0 && box.height > 0 && box.right > 1 && box.bottom > 1 && box.left < innerWidth - 1 && box.top < innerHeight - 1
})`

const CHOOSE = `(element, value) => {
  if (!(element instanceof HTMLSelectElement) || ![...element.options].some((option) => option.value === value)) return false
  element.value = value
  element.dispatchEvent(new Event('input', { bubbles: true }))
  element.dispatchEvent(new Event('change', { bubbles: true }))
  return true
}`

type Evaluate = ReturnType<typeof evaluateWith>

type Read = () => Promise<Shown>

// Reads until the screen stops changing: a list that arrives late is part of what the person sees.
const readWith =
  (evaluate: Evaluate): Read =>
  async () => {
    let last = ''
    let same = 0

    for (let poll = 0; poll < POLLS && same < STILL; poll += 1) {
      const next = JSON.stringify(await evaluate(READ).catch(() => null))

      same = next === last && next !== 'null' ? same + 1 : 0
      last = next
      await sleep(POLL)
    }

    const value: unknown = JSON.parse(last)

    if (!isShown(value)) throw new Error('the page could not be read')


    return value
  }

// The trips of the browser's own buttons: the address bar, reload and Back.
const travelWith = (cdp: Cdp, heard: { status: number }, read: Read) => ({
  go: async (url: string) => {
    const loaded = cdp.once('Page.loadEventFired', LOAD_TIMEOUT)

    try {
      const answer = await cdp.send('Page.navigate', { url })
      const refused = isRecord(answer) ? answer['errorText'] : undefined

      if (typeof refused === 'string' && refused !== '') throw new Error(`cannot open ${url}: ${refused}`)

      await loaded.done
    } finally {
      loaded.cancel()
    }

    if (heard.status >= HTTP_ERROR) throw new Error(`${url} answered HTTP ${String(heard.status)}`)


    return read()
  },
  reload: async () => {
    const loaded = cdp.once('Page.loadEventFired', LOAD_TIMEOUT)

    await cdp
      .send('Page.reload')
      .then(() => loaded.done)
      .finally(loaded.cancel)

    return read()
  },
  back: async () => {
    const { index, entries } = await historyOf(cdp)
    const entry = entries[index - 1]

    if (entry === undefined) throw new Error('there is no earlier entry to go back to')

    await cdp.send('Page.navigateToHistoryEntry', { entryId: entry.id })
    await sleep(SETTLE)

    return read()
  },
  entries: async () => (await historyOf(cdp)).index,
})

const handsWith = (cdp: Cdp, evaluate: Evaluate, read: Read) => {
  const click = async (selector: string, which: 'first' | 'last' = 'first') => {
    const point = await evaluate(pointOf(selector, which))

    if (!Array.isArray(point)) throw new Error(`nothing visible matches ${selector}`)

    const at = { x: Number(point[0]), y: Number(point[1]), button: 'left', clickCount: 1 }

    // A scroll the click caused is saved by the page a moment later: a person is never this fast either.
    await sleep(SETTLE)
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...at })
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...at })

    return read()
  }

  const type = async (selector: string, text: string) => {
    await click(selector)

    for (const key of text) await cdp.send('Input.insertText', { text: key })

    return read()
  }

  const choose = async (selector: string, value: string) => {
    const done = await evaluate(`(${CHOOSE})(document.querySelector(${JSON.stringify(selector)}), ${JSON.stringify(value)})`)

    if (done !== true) throw new Error(`${selector} is not a <select> with an option value "${value}"`)


    return read()
  }

  const act = (step: Step) => {
    if (step.kind === 'click') return click(step.selector)

    return step.kind === 'type' ? type(step.selector, step.value) : choose(step.selector, step.value)
  }

  return { click, act }
}

export const openTab = async (cdp: Cdp, size: Size) => {
  const evaluate = evaluateWith(cdp)
  const heard = listen(cdp)
  const read = readWith(evaluate)

  await Promise.all(['Page.enable', 'Runtime.enable', 'Network.enable'].map((method) => cdp.send(method)))
  await cdp.send('Emulation.setDeviceMetricsOverride', { ...size, deviceScaleFactor: 1 })
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true })

  return {
    errors: heard.errors,
    ...travelWith(cdp, heard, read),
    ...handsWith(cdp, evaluate, read),
    // The last match is scrolled into view, as a person does before clicking it.
    reveal: async (selector: string) => {
      if (!Array.isArray(await evaluate(pointOf(selector, 'last')))) throw new Error(`nothing visible matches ${selector}`)


      return read()
    },
    isOnScreen: async (selector: string) => (await evaluate(`(${ON_SCREEN})(${JSON.stringify(selector)})`)) === true,
  }
}
