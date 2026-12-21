// Presses Enter, then Space, on every hand-made control Tab reaches. A div with tabindex shows a ring and has a
// name, and still does nothing for a keyboard user when only its click is handled.

import { isRecord } from '../kit/result.ts'
import type { Handmade } from '../probe/types.ts'
import type { Observation } from './findings.ts'
import { clickHandlerOf, hasKeyHandler } from './handlers.ts'
import type { KeyName, Page } from './page.ts'
import type { Plan } from './plan.ts'

// Each control costs a page load.
const MAX_CONTROLS = 12
// Time for a handler to change something on screen.
const SETTLE = 150

type Suspect = { index: number; sel: string; cause: string; sev: 'issue' | 'warn' }

const isHandmade = (value: unknown): value is Handmade => isRecord(value) && typeof value['key'] === 'number' && typeof value['sel'] === 'string' && typeof value['role'] === 'string'

const listControls = async (page: Page, plan: Plan) => {
  const found = await page.evaluate(`globalThis.__focus.handmade(${JSON.stringify(plan.openers)}, ${JSON.stringify(plan.opener)})`)

  return Array.isArray(found) ? found.filter(isHandmade) : []
}

// What a silent control would mean, from who listens for its click. Null when nothing says it should act.
const suspectOf = async (page: Page, control: Handmade, index: number): Promise<Suspect | null> => {
  const handler = await clickHandlerOf(page, control.key, false)

  if (handler === 'none' || (handler === 'above' && control.role === '')) return null

  if (handler === 'above') return { index, sel: control.sel, sev: 'warn', cause: 'Enter and Space change nothing; its click may be handled by an ancestor' }

  if (await hasKeyHandler(page, control.key)) return { index, sel: control.sel, sev: 'warn', cause: 'it listens for keys, but Enter and Space change nothing that can be seen' }


  return { index, sel: control.sel, sev: 'issue', cause: 'it handles the click, but neither Enter nor Space' }
}

const answersTo = async (page: Page, key: KeyName, url: string) => {
  await page.press(key)
  await new Promise((resolve) => setTimeout(resolve, SETTLE))

  if ((await page.url()) !== url) return true


  // The probe is gone when the key reloaded the page or posted a form: that is an answer too.
  return (await page.evaluate('globalThis.__focus === undefined || globalThis.__focus.hasAnswered()')) === true
}

const isSilent = async (page: Page, plan: Plan, index: number) => {
  const control = (await listControls(page, plan))[index]

  if (control === undefined) return false


  const url = await page.url()

  await page.evaluate(`globalThis.__focus.focusKey(${String(control.key)})`)
  await page.frame()

  if ((await page.evaluate('globalThis.__focus.activeKey()')) !== control.key) return false


  await page.evaluate('globalThis.__focus.watchAnswer()')

  return !(await answersTo(page, 'Enter', url)) && !(await answersTo(page, 'Space', url))
}

export type Activation = { observations: Observation[]; untried: number }

// Starts from a freshly loaded page, and loads it again for each control: an earlier key may have changed it.
export const testActivation = async (page: Page, reload: () => Promise<void>, plan: Plan): Promise<Activation> => {
  await reload()

  const suspects: Suspect[] = []

  for (const [index, control] of (await listControls(page, plan)).entries()) {
    const suspect = await suspectOf(page, control, index)

    if (suspect !== null) suspects.push(suspect)
  }

  const observations: Observation[] = []

  for (const { index, sel, cause, sev } of suspects.slice(0, MAX_CONTROLS)) {
    await reload()

    if (await isSilent(page, plan, index)) observations.push({ rule: 'no-key-action', sel, cause, sev })
  }

  return { observations, untried: Math.max(0, suspects.length - MAX_CONTROLS) }
}
