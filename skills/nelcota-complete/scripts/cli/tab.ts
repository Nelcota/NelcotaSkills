// One clean tab: real clicks and keys, what the list shows, the questions the page asks and the errors it throws.

import { pressAimed } from '../kit/aim.ts'
import type { Cdp } from '../kit/cdp.ts'
import { createLoader } from '../kit/load.ts'
import { isRecord } from '../kit/result.ts'
import type { Step } from './args.ts'
import { literal } from './literal.ts'

// ticked: null when the row has no checkbox.
export type Row = { text: string; ticked: boolean | null }

export type Shown = { rows: Row[]; lines: string[]; count: string | null; all: boolean | null }

export type Look = { rows: string | null; all: string | null; count: string | null }

export type Tab = Awaited<ReturnType<typeof openTab>>

const SIZE = { width: 1280, height: 800, mobile: false, deviceScaleFactor: 1 }
const POLL = 100
const STILL = 4
const POLLS = 60
const HTTP_ERROR = 400
const EXTRA = ' zq'

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

// Matches through open shadow roots, the page's own first, and the helpers every read shares.
const SHARED = `const deep = (selector, root = document) => [
  ...root.querySelectorAll(selector),
  ...[...root.querySelectorAll('*')].flatMap((element) => (element.shadowRoot === null ? [] : deep(selector, element.shadowRoot))),
]
const isDrawn = (element) => element.checkVisibility({ visibilityProperty: true })
const tickOf = (element) => {
  if (element instanceof HTMLInputElement) return element.type === 'checkbox' ? element.checked : null
  const state = element.getAttribute('aria-checked') ?? element.getAttribute('aria-selected')
  return state === null ? null : state === 'true'
}
const BOX = 'input[type="checkbox"], [role="checkbox"]'`

const readOf = ({ rows, all, count }: Look) => `(() => {
  ${SHARED}
  const found = ${rows === null ? '[]' : `deep(${literal(rows)}).filter(isDrawn)`}
  const master = ${all === null ? 'undefined' : `deep(${literal(all)}).find(isDrawn)`}
  const count = ${count === null ? 'undefined' : `deep(${literal(count)}).find(isDrawn)`}
  return {
    rows: found.map((row) => {
      const box = row.matches(BOX) ? row : row.querySelector(BOX)
      return { text: (row.innerText ?? '').replaceAll(/\\s+/g, ' ').trim(), ticked: box === null ? null : tickOf(box) }
    }),
    lines: (document.body?.innerText ?? '').split('\\n').map((line) => line.replaceAll(/\\s+/g, ' ').trim()).filter((line) => line !== ''),
    count: count === undefined ? null : (count.innerText ?? '').trim(),
    all: master === undefined ? null : tickOf(master),
  }
})()`

const isShown = (value: unknown): value is Shown => isRecord(value) && Array.isArray(value['rows']) && Array.isArray(value['lines'])

const evaluateWith = (cdp: Cdp) => async (expression: string): Promise<unknown> => {
  const response = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  const exception = isRecord(response) ? response['exceptionDetails'] : undefined
  const result = isRecord(response) ? response['result'] : undefined

  if (isRecord(exception)) throw new Error('the page refused a read: check that every selector is valid CSS')


  return isRecord(result) ? result['value'] : undefined
}

const messageOf = (params: unknown) => {
  const details = isRecord(params) ? params['exceptionDetails'] : undefined
  const thrown = isRecord(details) ? details['exception'] : undefined
  const text = isRecord(thrown) ? thrown['description'] : undefined

  return (typeof text === 'string' ? text : String(isRecord(details) ? details['text'] : 'unknown')).split('\n')[0] ?? ''
}

// says: how the next browser dialog is answered. asked: what those dialogs said.
type Heard = { errors: string[]; asked: string[]; says: boolean; status: number }

const listen = (cdp: Cdp): Heard => {
  const heard: Heard = { errors: [], asked: [], says: true, status: 0 }

  cdp.on('Runtime.exceptionThrown', (params) => heard.errors.push(messageOf(params)))
  cdp.on('Page.javascriptDialogOpening', (params) => {
    const isQuestion = isRecord(params) && params['type'] === 'confirm'

    if (isQuestion) heard.asked.push(String(params['message']))

    cdp.send('Page.handleJavaScriptDialog', { accept: isQuestion ? heard.says : true }).catch(() => undefined)
  })
  cdp.on('Network.responseReceived', (params) => {
    const response = isRecord(params) && params['type'] === 'Document' ? params['response'] : undefined

    if (isRecord(response)) heard.status = Number(response['status'])
  })

  return heard
}

// Where to click the element; over: what a click there would hit instead of it.
const pointOf = (element: string) => `(() => {
  ${SHARED}
  const element = ${element}
  if (!element) return null
  globalThis.__aimed = element
  element.scrollIntoView({ block: 'center', behavior: 'instant' })
  const box = element.getBoundingClientRect()
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  const root = element.getRootNode()
  const hit = root.elementFromPoint(x, y)
  const isOwn = hit === null || element.contains(hit) || hit.contains(element) || hit.closest('label')?.control === element || hit.shadowRoot !== null
  return { x, y, over: isOwn ? null : hit.tagName.toLowerCase() + (hit.id === '' ? '' : '#' + hit.id) }
})()`

const ON_SCREEN = (selector: string) => `(() => {
  ${SHARED}
  return deep(${literal(selector)}).some((element) => {
    const box = element.getBoundingClientRect()
    return element.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && box.width > 0 && box.height > 0 && box.right > 1 && box.bottom > 1 && box.left < innerWidth - 1 && box.top < innerHeight - 1
  })
})()`

const CHOOSE = `(element, value) => {
  if (!(element instanceof HTMLSelectElement) || ![...element.options].some((option) => option.value === value)) return false
  element.value = value
  element.dispatchEvent(new Event('input', { bubbles: true }))
  element.dispatchEvent(new Event('change', { bubbles: true }))
  return true
}`

// The fields of a form a person types in, with what is in them.
const TYPED = ':is(input:not([type="checkbox"], [type="radio"], [type="hidden"], [type="file"], [type="button"], [type="submit"], [type="reset"], [type="color"], [type="range"]), textarea)'

type Evaluate = ReturnType<typeof evaluateWith>
type Loader = ReturnType<typeof createLoader>

// Reads until the screen stops changing: a list that arrives late is part of what the person sees.
const readWith = (evaluate: Evaluate, loader: Loader, look: Look) => async (): Promise<Shown> => {
  await loader.settle()

  let last = ''
  let same = 0

  for (let poll = 0; poll < POLLS && same < STILL; poll += 1) {
    const next = JSON.stringify(await evaluate(readOf(look)))

    same = next === last ? same + 1 : 0
    last = next
    await sleep(POLL)
  }

  const value: unknown = JSON.parse(last)

  if (!isShown(value)) throw new Error('the page could not be read')


  return value
}

const isPoint = (value: unknown): value is { x: number; y: number; over: string | null } => isRecord(value) && typeof value['x'] === 'number' && typeof value['y'] === 'number'

const handsWith = (cdp: Cdp, evaluate: Evaluate) => {
  // element: an expression for the element, with deep() and isDrawn() at hand.
  const press = (element: string, name: string) => {
    const aim = async () => {
      const point = await evaluate(pointOf(element))

      if (!isPoint(point)) throw new Error(`nothing visible matches ${name}`)

      if (point.over !== null) throw new Error(`${name} cannot be clicked: ${point.over} is over it`)


      return point
    }

    return pressAimed(evaluate, aim, async ({ x, y }) => {
      const at = { x, y, button: 'left', clickCount: 1 }

      await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...at })
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...at })
    })
  }

  const click = (selector: string) => press(`deep(${literal(selector)}).find(isDrawn)`, selector)

  const type = async (selector: string, text: string) => {
    await click(selector)
    await evaluate(`(() => { ${SHARED}; deep(${literal(selector)}).find(isDrawn).select?.() })()`)
    await (text === '' ? cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Delete', code: 'Delete', windowsVirtualKeyCode: 46 }) : cdp.send('Input.insertText', { text }))
  }

  const choose = async (selector: string, value: string) => {
    const done = await evaluate(`(() => { ${SHARED}; return (${CHOOSE})(deep(${literal(selector)})[0], ${literal(value)}) })()`)

    if (done !== true) throw new Error(`${selector} is not a <select> with an option value "${value}"`)
  }

  const act = (step: Step) => {
    if (step.kind === 'click') return click(step.selector)


    return step.kind === 'type' ? type(step.selector, step.value) : choose(step.selector, step.value)
  }

  return { press, click, type, act }
}

const strings = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : [])

export const openTab = async (cdp: Cdp, look: Look) => {
  const evaluate = evaluateWith(cdp)
  const heard = listen(cdp)
  const loader = createLoader(cdp)
  const read = readWith(evaluate, loader, look)
  const hands = handsWith(cdp, evaluate)

  await Promise.all(['Page.enable', 'Runtime.enable', 'Network.enable'].map((method) => cdp.send(method)))
  await cdp.send('Emulation.setDeviceMetricsOverride', SIZE)
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true })

  const go = async (url: string) => {
    await loader.open(url, async () => {
      const answer = await cdp.send('Page.navigate', { url })
      const refused = isRecord(answer) ? answer['errorText'] : undefined

      if (typeof refused === 'string' && refused !== '') throw new Error(`cannot open ${url}: ${refused}`)


      return isRecord(answer) && typeof answer['loaderId'] === 'string'
    })

    if (heard.status >= HTTP_ERROR) throw new Error(`${url} answered HTTP ${String(heard.status)}`)


    return read()
  }

  const field = (panel: string, index: number) => `deep(${literal(panel)}).filter(isDrawn).flatMap((form) => [...form.querySelectorAll('${TYPED}')]).filter((input) => isDrawn(input) && !input.disabled && !input.readOnly)[${String(index)}]`

  return {
    read,
    heard,
    go,
    ...hands,
    // A control inside one row, or the row's checkbox.
    pressIn: (rows: string, index: number, inside: string) => hands.press(`(() => { const row = deep(${literal(rows)}).filter(isDrawn)[${String(index)}]; return row?.matches(${literal(inside)}) ? row : [...(row?.querySelectorAll(${literal(inside)}) ?? [])].find(isDrawn) })()`, `${inside} in row ${String(index + 1)}`),
    isBlank: async (expression: string) => (await evaluate(expression)) === true,
    isOnScreen: async (selector: string) => (await evaluate(ON_SCREEN(selector))) === true,
    valuesOf: async (panel: string) => strings(await evaluate(`(() => { ${SHARED}; return deep(${literal(panel)}).filter(isDrawn).flatMap((form) => [...form.querySelectorAll('${TYPED}, select')]).filter(isDrawn).map((input) => input.value) })()`)),
    // Puts text in every field, the way typing does; date and number fields take what they accept.
    fill: async (panel: string) => {
      const size = Number(await evaluate(`(() => { ${SHARED}; return deep(${literal(panel)}).filter(isDrawn).flatMap((form) => [...form.querySelectorAll('${TYPED}')]).filter((input) => isDrawn(input) && !input.disabled && !input.readOnly).length })()`))

      for (let index = 0; index < size; index += 1) {
        await evaluate(`(() => { ${SHARED}; const input = ${field(panel, index)}; input?.focus(); input?.select?.() })()`)
        await cdp.send('Input.insertText', { text: '7' })
      }

      return size
    },
    // One more character at the end of the first text field; null when the form has none.
    append: async (panel: string) => {
      const text = await evaluate(`(() => { ${SHARED}; const input = deep(${literal(panel)}).filter(isDrawn).flatMap((form) => [...form.querySelectorAll('input:not([type]), input[type="text"], textarea')]).find((field) => isDrawn(field) && !field.disabled && !field.readOnly && field.value !== '' && !/\\d$/.test(field.value)); if (!input) return null; input.focus(); input.setSelectionRange(input.value.length, input.value.length); return input.value })()`)

      if (typeof text !== 'string') return null

      await cdp.send('Input.insertText', { text: EXTRA })

      return `${text}${EXTRA}`
    },
  }
}
