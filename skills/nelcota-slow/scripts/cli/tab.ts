// One clean tab with its network in hand: real clicks and keys, and what the screen shows at any moment.

import type { Cdp } from '../kit/cdp.ts'
import { createLoader } from '../kit/load.ts'
import { isRecord } from '../kit/result.ts'
import type { Step } from './args.ts'
import { literal } from './literal.ts'
import { controlNetwork } from './network.ts'
import { readOf, SHARED, type Look, type Shown } from './signs.ts'

export type Tab = Awaited<ReturnType<typeof openTab>>

const SIZE = { width: 1280, height: 900, mobile: false, deviceScaleFactor: 1 }
const POLL = 100
const STILL = 4
const POLLS = 50
const APPEARS = 5000
// The page may move what is being pressed: a person would aim again.
const PRESSES = 3

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const evaluateWith = (cdp: Cdp) => async (expression: string): Promise<unknown> => {
  const response = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  const result = isRecord(response) ? response['result'] : undefined

  if (isRecord(response) && isRecord(response['exceptionDetails'])) throw new Error('the page refused a read: check that every selector is valid CSS')


  return isRecord(result) ? result['value'] : undefined
}

const isShown = (value: unknown): value is Shown => isRecord(value) && Array.isArray(value['lines']) && Array.isArray(value['rows'])

const textOf = (value: unknown) => (typeof value === 'string' ? value : '')

const isPoint = (value: unknown): value is { x: number; y: number } => isRecord(value) && typeof value['x'] === 'number' && typeof value['y'] === 'number'

const pointOf = (element: string) => `(() => {
  ${SHARED}
  const element = ${element}
  if (!element) return null
  element.scrollIntoView({ block: 'center', behavior: 'instant' })
  const box = element.getBoundingClientRect()
  globalThis.__pressed = { element, isHit: null }
  addEventListener('click', (event) => { globalThis.__pressed.isHit = event.composedPath().includes(element) }, { capture: true, once: true })
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
})()`

// The click fell beside the element because the page moved it: a row or a banner arrived. One still under the point was covered.
const missedAt = (x: number, y: number) => `(() => {
  const { element, isHit } = globalThis.__pressed ?? {}
  if (isHit !== false || !element.isConnected) return false
  const box = element.getBoundingClientRect()
  return ${x} < box.left || ${x} > box.right || ${y} < box.top || ${y} > box.bottom
})()`

const CHOOSE = `(element, value) => {
  if (!(element instanceof HTMLSelectElement) || ![...element.options].some((option) => option.value === value)) return false
  element.value = value
  element.dispatchEvent(new Event('input', { bubbles: true }))
  element.dispatchEvent(new Event('change', { bubbles: true }))
  return true
}`

type Evaluate = ReturnType<typeof evaluateWith>

const handsWith = (cdp: Cdp, evaluate: Evaluate) => {
  // element: an expression for the element, with deep() and isDrawn() at hand.
  const press = async (element: string, name: string) => {
    let tries = 0

    for (let waited = 0; waited <= APPEARS; waited += POLL) {
      const point = await evaluate(pointOf(element))

      if (isPoint(point)) {
        const at = { x: point.x, y: point.y, button: 'left', clickCount: 1 }

        await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...at })
        await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...at })

        tries += 1

        const hasMissed = await evaluate(missedAt(point.x, point.y)).catch(() => false)

        if (hasMissed !== true || tries === PRESSES) return

        continue
      }

      await sleep(POLL)
    }

    throw new Error(`nothing visible matches ${name}`)
  }

  const click = (selector: string) => press(`deep(${literal(selector)}).find(isDrawn)`, selector)

  const act = async (step: Step) => {
    await (step.kind === 'select' ? choose(step.selector, step.value) : click(step.selector))

    if (step.kind !== 'type') return

    await evaluate(`(() => { ${SHARED}; deep(${literal(step.selector)}).find(isDrawn)?.select?.() })()`)
    await cdp.send('Input.insertText', { text: step.value })
  }

  const choose = async (selector: string, value: string) => {
    const isDone = await evaluate(`(() => { ${SHARED}; return (${CHOOSE})(deep(${literal(selector)})[0], ${literal(value)}) })()`)

    if (isDone !== true) throw new Error(`${selector} is not a <select> with an option value "${value}"`)
  }

  return { press, click, act }
}

type Screen = { evaluate: Evaluate; settle: () => Promise<void>; wanted: Look }

const watchScreen = ({ evaluate, settle, wanted }: Screen) => {
  const now = async (): Promise<Shown> => {
    const value = await evaluate(readOf(wanted))

    if (!isShown(value)) throw new Error('the page could not be read')


    return value
  }

  // Reads until the screen stops changing.
  const calm = async (): Promise<Shown> => {
    await settle()

    let last = await now()
    let same = 0

    for (let poll = 0; poll < POLLS && same < STILL; poll += 1) {
      await sleep(POLL)

      const next = await now()

      same = JSON.stringify(next) === JSON.stringify(last) ? same + 1 : 0
      last = next
    }

    return last
  }

  // The first look that has what is wanted, or the last one when time runs out.
  const until = async (hasIt: (shown: Shown) => boolean, limit: number): Promise<Shown> => {
    const end = Date.now() + limit
    let shown = await now()

    while (!hasIt(shown) && Date.now() < end) {
      await sleep(POLL)
      shown = await now()
    }

    return shown
  }

  return { now, calm, until }
}

export const openTab = async (cdp: Cdp, wanted: Look) => {
  const evaluate = evaluateWith(cdp)

  // A question of the page is answered yes, as the person who pressed the button would.
  cdp.on('Page.javascriptDialogOpening', () => {
    cdp.send('Page.handleJavaScriptDialog', { accept: true }).catch(() => undefined)
  })

  await Promise.all(['Page.enable', 'Runtime.enable', 'Network.enable'].map((method) => cdp.send(method)))
  await cdp.send('Emulation.setDeviceMetricsOverride', SIZE)
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true })

  const loader = createLoader(cdp)
  const network = await controlNetwork(cdp)
  const hands = handsWith(cdp, evaluate)

  return {
    evaluate,
    network,
    ...watchScreen({ evaluate, settle: loader.settle, wanted }),
    ...hands,
    send: cdp.send,
    on: cdp.on,
    go: (url: string) =>
      loader.open(url, async () => {
        const answer = await cdp.send('Page.navigate', { url })
        const refused = isRecord(answer) ? answer['errorText'] : undefined

        if (typeof refused === 'string' && refused !== '') throw new Error(`cannot open ${url}: ${refused}`)


        return isRecord(answer) && typeof answer['loaderId'] === 'string'
      }),
    // A control inside one row, or the row itself.
    pressIn: (rows: string, index: number, inside: string) => {
      const row = `deep(${literal(rows)}).filter(isDrawn)[${String(index)}]`
      const target = inside === '.' ? row : `[...(${row}?.querySelectorAll(${literal(inside)}) ?? [])].find(isDrawn)`

      return hands.press(target, `${inside} in row ${String(index + 1)}`)
    },
    valueOf: async (selector: string) => textOf(await evaluate(`(() => { ${SHARED}; return deep(${literal(selector)}).find(isDrawn)?.value ?? '' })()`)),
  }
}
