// One clean tab: opens the page, reads it, and has a mouse.

import type { Change, Spot, Thing } from '../probe/types.ts'
import type { Cdp } from '../kit/cdp.ts'
import { createLoader } from '../kit/load.ts'
import { isRecord } from '../kit/result.ts'
import type { Step } from './args.ts'
import { literal } from './literal.ts'
import { watchClicks } from './trace.ts'

export type Tab = Awaited<ReturnType<typeof openTab>>

const HEIGHT = 900
const TURN = 100
const STILL = 3
const TURNS = 50
const APPEARS = 5000

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

const evaluateWith = (cdp: Cdp) => async (expression: string): Promise<unknown> => {
  const response = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  const problem = isRecord(response) ? response['exceptionDetails'] : undefined
  const thrown = isRecord(problem) ? problem['exception'] : undefined

  if (isRecord(problem)) throw new Error(`the page refused a read: ${String(isRecord(thrown) ? thrown['description'] : problem['text']).split('\n')[0] ?? ''}`)

  const result = isRecord(response) ? response['result'] : undefined

  return isRecord(result) ? result['value'] : undefined
}

type Evaluate = ReturnType<typeof evaluateWith>

const isPoint = (value: unknown): value is { x: number; y: number } => isRecord(value) && typeof value['x'] === 'number' && typeof value['y'] === 'number'

const isThing = (value: unknown): value is Thing => isRecord(value) && typeof value['id'] === 'string' && typeof value['key'] === 'number'

const isSpot = (value: unknown): value is Spot => isPoint(value) || (isRecord(value) && typeof value['by'] === 'string')

const isChange = (value: unknown): value is Change => isRecord(value) && 'elsewhere' in value && Array.isArray(value['said'])

// The questions the script asks of the page, each answered by a function of scripts/probe.
const readerWith = (evaluate: Evaluate) => {
  const ask = (call: string) => evaluate(`globalThis.__clicks.${call}`)

  return {
    collect: async (scope: string | null, skip: string | null) => {
      const found = await ask(`collect(${scope === null ? 'null' : literal(scope)}, ${skip === null ? 'null' : literal(skip)})`)

      return Array.isArray(found) ? found.filter(isThing) : []
    },
    spotOf: async (key: number) => {
      const spot = await ask(`spotOf(${String(key)})`)

      return isSpot(spot) ? spot : null
    },
    changeSince: async (key: number) => {
      const change = await ask(`changeSince(${String(key)})`)

      return isChange(change) ? change : null
    },
    rest: async () => Number(await ask('rest()')),
    ready: () => ask('ready()'),
    leave: () => ask('leave()'),
    looksDifferent: async (key: number) => (await ask(`looksDifferent(${String(key)})`)) === true,
    isSelected: async (key: number) => (await ask(`isSelectedNow(${String(key)})`)) === true,
    hasPart: async (hash: string) => (await ask(`hasPart(${literal(hash)})`)) === true,
  }
}

const CHOOSE = `(element, value) => {
  if (!(element instanceof HTMLSelectElement) || ![...element.options].some((option) => option.value === value)) return false
  element.value = value
  element.dispatchEvent(new Event('input', { bubbles: true }))
  element.dispatchEvent(new Event('change', { bubbles: true }))
  return true
}`

const handsWith = (cdp: Cdp, evaluate: Evaluate) => {
  const mouse = (type: string, x: number, y: number) => cdp.send('Input.dispatchMouseEvent', { type, x, y, ...(type === 'mouseMoved' ? {} : { button: 'left', clickCount: 1 }) })

  const press = async (x: number, y: number) => {
    await mouse('mousePressed', x, y)
    await mouse('mouseReleased', x, y)
  }

  const pressOn = async (selector: string) => {
    for (let waited = 0; waited <= APPEARS; waited += TURN) {
      const point = await evaluate(`(() => {
        const element = [...document.querySelectorAll(${literal(selector)})].find((one) => one.checkVisibility({ visibilityProperty: true }))
        element?.scrollIntoView({ block: 'center', behavior: 'instant' })
        const box = element?.getBoundingClientRect()
        return box === undefined ? null : { x: box.x + box.width / 2, y: box.y + box.height / 2 }
      })()`)

      if (isPoint(point)) return press(point.x, point.y)

      await sleep(TURN)
    }

    throw new Error(`nothing visible matches ${selector}`)
  }

  const act = async (step: Step) => {
    if (step.kind === 'select') {
      const isDone = await evaluate(`(${CHOOSE})(document.querySelector(${literal(step.selector)}), ${literal(step.value)})`)

      if (isDone !== true) throw new Error(`${step.selector} is not a <select> with an option value "${step.value}"`)

      return
    }

    await pressOn(step.selector)

    if (step.kind !== 'type') return

    await evaluate(`document.querySelector(${literal(step.selector)})?.select?.()`)
    await cdp.send('Input.insertText', { text: step.value })
  }

  return { press, act, move: (x: number, y: number) => mouse('mouseMoved', x, y) }
}

export type Setup = { snippet: string; width: number; memory: string }

const prepare = async (cdp: Cdp, { snippet, width, memory }: Setup) => {
  await Promise.all(['Page.enable', 'Runtime.enable', 'Network.enable'].map((method) => cdp.send(method)))
  await cdp.send('Emulation.setDeviceMetricsOverride', { width, height: HEIGHT, mobile: false, deviceScaleFactor: 1 })
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true })
  await cdp.send('Page.setInterceptFileChooserDialog', { enabled: true })
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `${memory}\n${snippet}` })
}

// Until the screen stops changing, or only what never stops is left.
const stillWith = (rest: () => Promise<number>) => async () => {
  let still = 0

  for (let turn = 0; turn < TURNS && still < STILL; turn += 1) {
    still = (await rest()) === 0 ? still + 1 : 0
    await sleep(TURN)
  }
}

export const openTab = async (cdp: Cdp, setup: Setup) => {
  const evaluate = evaluateWith(cdp)
  const place = { url: '' }
  const loader = createLoader(cdp)
  const trace = watchClicks(cdp, () => place.url)
  const reader = readerWith(evaluate)
  const still = stillWith(reader.rest)

  await prepare(cdp, setup)

  return {
    evaluate,
    trace,
    ...reader,
    ...handsWith(cdp, evaluate),
    settle: loader.settle,
    still,
    calm: async () => {
      await loader.settle()
      await still()
    },
    go: async (url: string) => {
      place.url = url

      await loader.open(url, async () => {
        const answer = await cdp.send('Page.navigate', { url })
        const refused = isRecord(answer) ? answer['errorText'] : undefined

        if (typeof refused === 'string' && refused !== '') throw new Error(`cannot open ${url}: ${refused}`)

        return isRecord(answer) && typeof answer['loaderId'] === 'string'
      })
    },
  }
}
