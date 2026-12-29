// The screen before and after a click, element by element, and what of it moves on its own.

import type { Change } from './types.ts'
import { elementOf } from './things.ts'
import { allIn, isDrawn, isWithin, nameOf, parentOf, tidy, whereIs } from './shown.ts'

type Look = { state: string; paint: string }
type Looks = Map<Element, Look>

const STATES = ['aria-expanded', 'aria-selected', 'aria-pressed', 'aria-checked', 'aria-current', 'aria-busy', 'aria-invalid', 'aria-sort', 'data-state', 'src', 'open', 'd']
const PAINTS = ['color', 'backgroundColor', 'backgroundImage', 'borderTopColor', 'opacity', 'transform', 'rotate', 'scale', 'translate', 'fill', 'textDecorationLine', 'fontWeight'] as const
const OFTEN = 3

const ownText = (element: Element) => tidy([...element.childNodes].flatMap((node) => (node instanceof Text ? [node.data] : [])).join(' '))

const fieldOf = (element: Element) => {
  if (element instanceof HTMLInputElement) return `${element.value}|${String(element.checked)}|${element.type}`

  if (element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement) return element.value

  return element instanceof HTMLMediaElement ? String(element.paused) : ''
}

const lookAt = (element: Element): Look => {
  const box = element.getBoundingClientRect()
  const style = getComputedStyle(element)
  const place = [box.x + scrollX, box.y + scrollY, box.width, box.height].map(Math.round).join(',')

  return {
    state: [element.localName, ownText(element), fieldOf(element), ...STATES.map((name) => element.getAttribute(name) ?? '')].join('|'),
    paint: [place, ...PAINTS.map((name) => style[name])].join('|'),
  }
}

// A tooltip comes from the pointer being there, not from the click.
// A designed box or switch hides the real one, and may be drawn by a rule this cannot read: the real one tells.
const lookAll = (): Looks => new Map(allIn(document).filter((element) => (isDrawn(element) || element instanceof HTMLInputElement) && element.closest('[role="tooltip"]') === null).map((element) => [element, lookAt(element)]))

const memory: { rest: Looks; hover: Looks; moves: Map<Element, number>; scrolls: number; active: Element | null } = { rest: new Map(), hover: new Map(), moves: new Map(), scrolls: 0, active: null }

const isRestless = (element: Element) => (memory.moves.get(element) ?? 0) >= OFTEN

const isSame = (a: Look | undefined, b: Look | undefined) => a?.state === b?.state && a?.paint === b?.paint

// Called until it answers 0. A clock or a banner never gets there: after a few turns it counts as moving on its own.
export const rest = () => {
  const now = lookAll()
  const changed = [...new Set([...now.keys(), ...memory.rest.keys()])].filter((element) => !isSame(now.get(element), memory.rest.get(element)))

  for (const element of changed) memory.moves.set(element, (memory.moves.get(element) ?? 0) + 1)

  memory.rest = now

  return changed.filter((element) => !isRestless(element)).length
}

const scrollSum = () => scrollY + scrollX + allIn(document).reduce((sum, element) => sum + element.scrollTop + element.scrollLeft, 0)

// With the pointer over the thing, so its hover is not taken for an answer.
export const ready = () => {
  memory.hover = lookAll()
  memory.scrolls = scrollSum()
  memory.active = document.activeElement
  events().length = 0
}

// Filled by the listeners that run before the page's own scripts.
declare global {
  var __clickEvents: string[] | undefined
}

const events = (): string[] => (globalThis.__clickEvents ??= [])

// An element drawn again by the framework with the same look is no change.
const newOnes = (now: Looks, before: Looks) => {
  const spare = [...before].filter(([element]) => !now.has(element)).map(([, look]) => look)

  return [...now].filter(([element]) => !before.has(element)).filter(([, look]) => {
    const at = spare.findIndex((other) => isSame(other, look))

    if (at !== -1) spare.splice(at, 1)

    return at === -1
  })
}

const wordsFor = (element: Element, verb: string) => {
  const name = nameOf(element)

  return `${name === '' ? whereIs(element) : name} ${verb}`
}

const ownChange = (now: Looks, before: Looks, thing: Element, fresh: Element[]): Change['own'] => {
  const mine = [...now].filter(([element]) => isWithin(element, thing) && before.has(element) && !isRestless(element))

  if (mine.some(([element, look]) => look.state !== before.get(element)?.state) || fresh.some((element) => ownText(element) !== '')) return 'state'

  return fresh.length > 0 || mine.some(([element, look]) => look.paint !== before.get(element)?.paint) ? 'paint' : null
}

// The boxes around the thing grow with it: they say nothing of their own.
const isAround = (element: Element, thing: Element) => isWithin(thing, element)

const elsewhere = (now: Looks, before: Looks, thing: Element, fresh: Element[]) => {
  const [added] = fresh.filter((element) => !isWithin(element, thing) && !isAround(element, thing))

  if (added !== undefined) return wordsFor(added, 'appears')

  const gone = newOnes(before, now).map(([element]) => element).find((element) => !isRestless(element) && !isWithin(element, thing) && !isAround(element, thing))

  if (gone !== undefined) return 'something leaves the screen'

  const other = [...now].find(([element, look]) => before.has(element) && !isRestless(element) && !isWithin(element, thing) && !isAround(element, thing) && !isSame(look, before.get(element)))

  return other === undefined ? null : wordsFor(other[0], 'changes')
}

export const changeSince = (key: number): Change => {
  const thing = elementOf(key) ?? document.documentElement
  const now = lookAll()
  const fresh = newOnes(now, memory.hover).map(([element]) => element).filter((element) => !isRestless(element) && !isRestless(parentOf(element) ?? element))
  const { activeElement } = document
  const hasMoved = activeElement !== null && activeElement !== document.body && activeElement !== memory.active && !isWithin(activeElement, thing) && !isWithin(thing, activeElement)

  return {
    elsewhere: elsewhere(now, memory.hover, thing, fresh.filter((element) => !isWithin(element, thing))),
    own: ownChange(now, memory.hover, thing, fresh.filter((element) => isWithin(element, thing))),
    hasScrolled: Math.abs(scrollSum() - memory.scrolls) > 1,
    said: [...events(), ...(hasMoved ? ['takes the cursor to a field'] : [])],
  }
}

export const leave = () => {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
}

// With the pointer gone and the focus out: is it drawn as it was before anyone came near?
export const looksDifferent = (key: number) => {
  const thing = elementOf(key)

  if (thing === null || !thing.isConnected) return false

  return [thing, ...allIn(thing)].some((element) => memory.rest.has(element) && !isRestless(element) && isDrawn(element) && !isSame(lookAt(element), memory.rest.get(element)))
}
