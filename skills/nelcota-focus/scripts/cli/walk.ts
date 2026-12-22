// Presses Tab through the page like a keyboard user and records every stop: where it is, whether its ring shows,
// whether a pinned bar hides it, and the name a screen reader would read.

import type { Box, Snap } from '../probe/types.ts'
import { isRecord } from '../kit/result.ts'
import type { Page } from './page.ts'

export type Ring = 'shown' | 'none' | 'skipped'

export type Stop = Snap & { n: number; ring: Ring; name: string; role: string }

// complete: Tab went round the page. trap: it cycles among some stops and never reaches the rest.
// stuck: a Tab press left focus where it was. cap: the page has more stops than the audit walks.
export type Ending = 'complete' | 'trap' | 'stuck' | 'cap'

export type Walk = { stops: Stop[]; ending: Ending; loopFrom: number }

const isBox = (value: unknown): value is Box => isRecord(value) && ['x', 'y', 'w', 'h'].every((key) => typeof value[key] === 'number')

export const isSnap = (value: unknown): value is Snap =>
  isRecord(value) && typeof value['key'] === 'number' && typeof value['sel'] === 'string' && isBox(value['box']) && (value['clip'] === null || isBox(value['clip']))

const readName = (value: unknown, field: string) => {
  const entry = isRecord(value) ? value[field] : undefined
  const text = isRecord(entry) ? entry['value'] : undefined

  return typeof text === 'string' ? text : ''
}

// The accessible name and role as the browser computes them for assistive technology.
const accessibleOf = async (page: Page) => {
  const objectId = await page.objectOf('globalThis.__focus.active()')

  if (objectId === null) return { name: '', role: '' }


  const tree = await page.cdp.send('Accessibility.getPartialAXTree', { objectId, fetchRelatives: false }).catch(() => null)
  const nodes = isRecord(tree) && Array.isArray(tree['nodes']) ? tree['nodes'] : []
  const node: unknown = nodes.find((entry) => isRecord(entry) && entry['ignored'] !== true)

  await page.cdp.send('Runtime.releaseObject', { objectId }).catch(() => undefined)

  return { name: readName(node, 'name').trim(), role: readName(node, 'role') }
}

// The ring is what changes on screen when the element takes focus: the same area captured with and without it.
const ringOf = async (page: Page, snap: Snap): Promise<Ring> => {
  if (snap.clip === null) return 'skipped'


  const focused = await page.capture(snap.clip)

  await page.evaluate('globalThis.__focus.blurActive()')
  await page.frame()

  const unfocused = await page.capture(snap.clip)

  await page.evaluate('globalThis.__focus.refocus()')
  await page.frame()

  return focused === unfocused ? 'none' : 'shown'
}

const snapNext = async (page: Page) => {
  await page.press('Tab')
  await page.frame()

  const raw = await page.evaluate('globalThis.__focus.snap()')

  return isSnap(raw) ? raw : null
}

const record = async (page: Page, snap: Snap, n: number): Promise<Stop> => {
  const ring = await ringOf(page, snap)
  const { name, role } = await accessibleOf(page)

  return { ...snap, n, ring, name, role }
}

type Step = { done: Walk } | { next: Stop } | { skip: true } | { lost: true }

// Focus came back to a stop already seen: round the page to the first one, else stuck on the last one, else a loop.
const endingAt = (stops: Stop[], seenAt: number): Walk => {
  if (seenAt === 0 || stops.length === 1) return { stops, ending: 'complete', loopFrom: -1 }

  if (seenAt === stops.length - 1) return { stops, ending: 'stuck', loopFrom: seenAt }


  return { stops, ending: 'trap', loopFrom: seenAt }
}

// What one Tab press means, given the stops so far.
const judge = async (page: Page, stops: Stop[], snap: Snap | null): Promise<Step> => {
  const last = stops.at(-1)

  // Nothing focused yet, or focus left the page for the browser's own controls after the last stop: Tab went round.
  if (snap === null) return last === undefined ? { skip: true } : { done: { stops, ending: 'complete', loopFrom: -1 } }

  // Inside an iframe the page sees the frame itself as focused: keep pressing until focus leaves it.
  if (snap.key === last?.key && snap.tag === 'iframe') return { skip: true }


  const seenAt = stops.findIndex((stop) => stop.key === snap.key)

  if (seenAt !== -1) return { done: endingAt(stops, seenAt) }


  const next = await record(page, snap, stops.length + 1)

  // The page put another element in its place while this one was read: its ring and name say nothing.
  if ((await page.evaluate(`globalThis.__focus.wasReplaced(${String(snap.key)})`)) === true) return { lost: true }


  return { next }
}

export const walkTabs = async (page: Page, maxStops: number): Promise<Walk & { lost: number }> => {
  await page.evaluate('document.activeElement?.blur?.(); window.scrollTo(0, 0)')

  const stops: Stop[] = []
  let lost = 0

  // A page with nothing to focus never gets a stop: a few presses prove it.
  const presses = maxStops + 3

  for (let press = 0; press < presses && stops.length < maxStops; press += 1) {
    const step = await judge(page, stops, await snapNext(page))

    if ('done' in step) return { ...step.done, lost }

    if ('next' in step) stops.push(step.next)

    if ('lost' in step) lost += 1
  }

  return { stops, ending: stops.length >= maxStops ? 'cap' : 'complete', loopFrom: -1, lost }
}

// Going back, Shift+Tab scrolls each stop in from the top, where a sticky header waits: the forward walk only ever
// brings stops in from the bottom. Returns the stops a bar covers on the way back, by key.
export const walkBack = async (page: Page, walk: Walk): Promise<Map<number, Snap>> => {
  const covered = new Map<number, Snap>()
  const last = walk.stops.at(-1)

  if (walk.ending !== 'complete' || last === undefined) return covered


  await page.evaluate(`globalThis.__focus.focusKey(${String(last.key)}); window.scrollTo(0, document.documentElement.scrollHeight)`)

  for (let press = 1; press < walk.stops.length; press += 1) {
    await page.press('ShiftTab')
    await page.frame()

    const raw = await page.evaluate('globalThis.__focus.snap()')

    if (isSnap(raw) && (raw.vis === 'covered' || raw.vis === 'partly')) covered.set(raw.key, raw)
  }

  await page.evaluate('document.activeElement?.blur?.()')

  return covered
}
