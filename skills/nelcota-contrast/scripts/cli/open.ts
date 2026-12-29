// Opens the state to audit with real clicks. The audit loads the page again for every run, so a menu opened by hand
// is closed by the time it is measured: the clicks are repeated on each load, and what they should show is checked.

import { pressAimed, type Point } from '../kit/aim.ts'
import { isRecord } from '../kit/result.ts'
import type { Page } from './page.ts'
import type { Plan } from './plan.ts'

export type Opening = Pick<Plan, 'open' | 'expect'>

const WAIT = 3000
const STEP = 50

const isPoint = (value: unknown): value is Point => isRecord(value) && typeof value['x'] === 'number' && typeof value['y'] === 'number'

const call = (page: Page, name: string, selector: string) => page.evaluate(`globalThis.__contrast.${name}(${JSON.stringify(selector)})`)

// Menus mount a moment after the click: ask until the answer is there or the time is over.
const until = async <T>(ask: () => Promise<T | null>): Promise<T | null> => {
  const end = Date.now() + WAIT

  for (;;) {
    const answer = await ask()

    if (answer !== null || Date.now() > end) return answer

    await new Promise((resolve) => setTimeout(resolve, STEP))
  }
}

const click = async (page: Page, { x, y }: Point) => {
  await page.cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
  await page.cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 })
  await page.cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 })
  await page.frame()
}

const aimAt = async (page: Page, selector: string) => {
  const point = await until(async () => {
    const found = await call(page, 'clickPoint', selector)

    return isPoint(found) ? found : null
  })

  if (point === null) throw new Error(`--open ${selector}: nothing visible matches it at this size`)


  return point
}

const clickOn = async (page: Page, selector: string) => {
  await pressAimed(page.evaluate, () => aimAt(page, selector), (point) => click(page, point))

  // A page that navigated has lost the probe: what is on screen is not the page the audit was asked for.
  if ((await page.evaluate('globalThis.__contrast === undefined')) === true) throw new Error(`--open ${selector}: the click left the page`)
}

export const openState = async (page: Page, { open, expect }: Opening) => {
  for (const selector of open) await clickOn(page, selector)

  if (expect === null) return


  const shown = await until(async () => ((await call(page, 'isOnScreenNow', expect)) === true ? true : null))

  if (shown === null) throw new Error(`--expect ${expect}: not on screen after the page opened${open.length === 0 ? '' : ` and ${open.join(', ')} was clicked`}`)
}

// Checked after every screen: a menu that closes when the page scrolls would leave its text unread and pass.
export const checkStillOpen = async (page: Page, expect: string | null) => {
  if (expect === null || (await call(page, 'isShowing', expect)) === true) return


  throw new Error(`--expect ${expect}: it closed while the page was read; if scrolling closes it, add --max-screens 1`)
}

export const checkWasRead = async (page: Page, expect: string | null, read: Set<number>) => {
  if (expect === null) return


  const keys = await call(page, 'keysIn', expect)

  if (Array.isArray(keys) && keys.some((key) => read.has(Number(key)))) return


  throw new Error(`--expect ${expect}: nothing inside it could be read, so its contrast is unknown`)
}
