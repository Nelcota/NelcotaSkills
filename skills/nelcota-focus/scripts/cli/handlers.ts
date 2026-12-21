// Whether an element acts on a click, asked to the browser: a hand cursor alone can be decoration.

import { isRecord } from '../kit/result.ts'
import type { Page } from './page.ts'

// own: it listens itself. above: only something around it does, which may or may not act for it. none: nothing does.
export type Handler = 'own' | 'above' | 'none'

const PRESSES = ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup']
const KEYS = ['keydown', 'keyup', 'keypress']
const WHOLE_SUBTREE = -1

const typeOf = (listener: unknown) => (isRecord(listener) ? String(listener['type']) : '')

// The event types heard on what the expression names; null when it names nothing.
const heardOn = async (page: Page, expression: string, depth: number): Promise<string[] | null> => {
  const objectId = await page.objectOf(expression)

  if (objectId === null) return null


  const answer = await page.cdp.send('DOMDebugger.getEventListeners', { objectId, depth })

  await page.cdp.send('Runtime.releaseObject', { objectId }).catch(() => undefined)

  const listeners: unknown = isRecord(answer) ? answer['listeners'] : undefined

  return Array.isArray(listeners) ? listeners.map(typeOf) : []
}

const hears = (types: string[] | null, wanted: string[]) => types?.some((type) => wanted.includes(type)) === true

const isHeardAbove = async (page: Page, key: number) => {
  for (let steps = 1; ; steps += 1) {
    const types = await heardOn(page, `globalThis.__focus.ancestorOf(${String(key)}, ${String(steps)})`, 1)

    if (hears(types, PRESSES)) return true

    if (types === null) break
  }

  return hears(await heardOn(page, 'document', 1), PRESSES) || hears(await heardOn(page, 'window', 1), PRESSES)
}

// inside: a listener on something within it counts as its own.
export const clickHandlerOf = async (page: Page, key: number, inside: boolean): Promise<Handler> => {
  if (hears(await heardOn(page, `globalThis.__focus.elementOf(${String(key)})`, inside ? WHOLE_SUBTREE : 1), PRESSES)) return 'own'


  return (await isHeardAbove(page, key)) ? 'above' : 'none'
}

export const hasKeyHandler = async (page: Page, key: number) => hears(await heardOn(page, `globalThis.__focus.elementOf(${String(key)})`, 1), KEYS)
