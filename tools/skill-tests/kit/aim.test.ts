// Pressing in a real Chromium: again when the page moved the element, and only once in every other case, since a
// second press would undo what the first did. Skipped without a browser.

import { afterAll, beforeAll, describe, expect, test } from 'bun:test'

import { pressAimed, type Point } from '#kit/aim.ts'
import { findBrowser, launchBrowser, type Launched } from '#kit/browser.ts'
import { connectCdp, type Cdp } from '#kit/cdp.ts'
import { isRecord } from '#kit/result.ts'

const BROWSER_TIMEOUT = 60_000

const open: { browser: Launched | null } = { browser: null }

const MOVE = `document.body.insertAdjacentHTML('afterbegin', '<div style="height:120px"></div>')`

const COUNT = `globalThis.count = 0
const el = document.getElementById('it')
el.addEventListener('click', () => { count += 1 })
`

const isPoint = (value: unknown): value is Point =>
  isRecord(value) && typeof value['x'] === 'number' && typeof value['y'] === 'number'

const evaluateWith = (cdp: Cdp) => async (expression: string) => {
  const answer = await cdp.send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  })
  const result = isRecord(answer) ? answer['result'] : undefined

  return isRecord(result) ? result['value'] : undefined
}

const AIM = `(() => {
  const element = document.getElementById('it')
  globalThis.__aimed = element
  const box = element.getBoundingClientRect()
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
})()`

const click = async (cdp: Cdp, point: Point) => {
  for (const type of ['mousePressed', 'mouseReleased']) {
    await cdp.send('Input.dispatchMouseEvent', {
      type,
      ...point,
      button: 'left',
      clickCount: 1,
    })
  }
}

const tap = async (cdp: Cdp, point: Point) => {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

const textOf = (value: unknown, name: string) => (isRecord(value) ? String(value[name]) : '')

// A tab of its own through the browser's socket: the test DOM's fetch refuses the DevTools address.
const onTab = async <T>(run: (cdp: Cdp) => Promise<T>) => {
  const client = await connectCdp(open.browser?.wsUrl ?? '')

  try {
    const target = await client.send('Target.createTarget', { url: 'about:blank' })
    const session = await client.send('Target.attachToTarget', {
      targetId: textOf(target, 'targetId'),
      flatten: true,
    })

    return await run(client.session(textOf(session, 'sessionId')))
  } finally {
    client.close()
  }
}

// Draws the page, presses #it, and gives how many times it was pressed and what the page counted.
const pressOn = (html: string, script: string, hand = click) =>
  onTab(async (cdp) => {
    const evaluate = evaluateWith(cdp)
    let presses = 0

    if (hand === tap) {
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
    }

    await evaluate(`document.body.innerHTML = ${JSON.stringify(html)}; ${script}`)
    await pressAimed(
      evaluate,
      async () => {
        const point = await evaluate(AIM)

        return isPoint(point) ? point : null
      },
      async (point) => {
        presses += 1
        await hand(cdp, point)
      },
    )

    return { presses, count: await evaluate('count') }
  })

const once = (event: string, run: string) =>
  `addEventListener('${event}', () => { ${run} }, { capture: true, once: true })`

const hasNoBrowser = findBrowser(null) === null

beforeAll(async () => {
  if (hasNoBrowser) return

  open.browser = await launchBrowser(findBrowser(null) ?? '', 'nelcota-kit-aim-')
}, BROWSER_TIMEOUT)

afterAll(async () => {
  await open.browser?.close()
})

describe.skipIf(hasNoBrowser)('pressing what the page may move', () => {
  test('presses a button that stays where it is once', async () => {
    expect(await pressOn('<button id="it">Go</button>', COUNT)).toEqual({
      presses: 1,
      count: 1,
    })
  })

  test('presses again when the button moved, with a mouse and with a finger', async () => {
    const html = '<button id="it">Go</button>'

    expect(await pressOn(html, COUNT + once('pointerdown', MOVE))).toEqual({
      presses: 2,
      count: 1,
    })
    expect(await pressOn(html, COUNT + once('touchstart', MOVE), tap)).toMatchObject({
      count: 1,
    })
  })

  test('gives up after three presses on a button that never stays', async () => {
    const script = `${COUNT}addEventListener('pointerdown', () => { ${MOVE} }, true)`

    expect(await pressOn('<button id="it">Go</button>', script)).toEqual({
      presses: 3,
      count: 0,
    })
  })
})

describe.skipIf(hasNoBrowser)('a second press that would do harm', () => {
  test('does not press again a button that moves because it was pressed', async () => {
    const script = `${COUNT}el.addEventListener('click', () => { ${MOVE} })`

    expect(await pressOn('<button id="it">Go</button>', script)).toEqual({
      presses: 1,
      count: 1,
    })
  })

  test('does not undo a button that acts when it is pressed, before the click', async () => {
    const script = `globalThis.count = 0
      document.getElementById('it').addEventListener('pointerdown', (event) => {
        count += 1
        event.currentTarget.setAttribute('aria-expanded', String(count % 2 === 1))
        ${MOVE}
      })`

    expect(await pressOn('<button id="it" aria-expanded="false">Go</button>', script)).toEqual({
      presses: 1,
      count: 1,
    })
  })

  test('does not untick a box ticked through its label, when its row moves', async () => {
    const html =
      '<label style="display:inline-block;position:relative;width:40px;height:40px"><input id="it" type="checkbox" style="margin:10px"><span style="position:absolute;inset:0"></span></label>'
    const script = `globalThis.count = 0
      document.getElementById('it').addEventListener('change', () => { count += 1; ${MOVE} })`

    expect(await pressOn(html, script)).toEqual({ presses: 1, count: 1 })
  })

  test('does not press again a button with something over it', async () => {
    const html =
      '<button id="it">Go</button><div style="position:fixed;inset:0;background:#fff"></div>'

    expect(await pressOn(html, COUNT)).toEqual({ presses: 1, count: 0 })
  })
})
