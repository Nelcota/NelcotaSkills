// What the audit does as a person would: which elements to hover, press and fill, and where.

import { elementBox } from '../probe/geometry.ts'
import { pushTo } from '../probe/memo.ts'
import { signaturePath } from '../probe/selector.ts'
import type { Point } from '../probe/types.ts'
import { closestSafe, ignoreSelector } from '../probe/walk.ts'
import { hoverSelectors } from './hover-rules.ts'

export type Aim = 'hover' | 'press' | 'field'

const MAX_HOVERS = 6
const MAX_PRESSES = 8
const MAX_FIELDS = 4

const PRESSABLE = 'button:not(:disabled), [role="tab"], [role="button"], input[type="submit"]'
const FIELDS = 'input:not([type="hidden"], [type="checkbox"], [type="radio"], [type="submit"], [type="button"], [type="file"], [type="range"], [type="color"]), textarea'
const LAYERS = 'dialog, [role="dialog"], [role="alertdialog"], [popover]'
// A GET that signs out is not stopped by the write guard.
const LEAVES = /log ?out|sign ?out|sair|deslogar|encerrar sess/i
const aimState: { targets: Map<string, Element>; isHit: boolean | null } = { targets: new Map(), isHit: null }

const isUsable = (el: Element, skip: string) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && closestSafe(el, skip) === null && !el.matches(':disabled, [aria-disabled="true"], [readonly]')

const labelOf = (el: Element) => `${el.getAttribute('aria-label') ?? ''} ${el.textContent}`

const usable = (selector: string, skip: string) => [...document.querySelectorAll(selector)].filter((el) => isUsable(el, skip))

const hoverables = (skip: string) =>
  hoverSelectors().flatMap((selector) => {
    try {
      return usable(selector, skip).slice(0, 1)
    } catch {
      return []
    }
  })

// Of each kind of button, the last one and then the first: in a row of tabs the first is usually the open one.
const pressables = (skip: string) => {
  const kinds = new Map<string, Element[]>()

  for (const el of usable(PRESSABLE, `${skip}, ${LAYERS}`)) {
    if (!LEAVES.test(labelOf(el))) pushTo(kinds, signaturePath(el), el)
  }

  const lists = [...kinds.values()]
  const picked = [...lists.flatMap((list) => list.at(-1) ?? []), ...lists.flatMap((list) => (list.length > 1 ? (list[0] ?? []) : []))]

  // Submitting may change the page for good: last.
  return picked.toSorted((a, b) => Number(isSubmit(a)) - Number(isSubmit(b)))
}

const isSubmit = (el: Element) => el.matches('form button:not([type="button"], [type="reset"]), input[type="submit"]')

const named = (els: readonly Element[]) => {
  const twins = new Map<string, number>()

  return els.map((el): [string, Element] => {
    const kind = signaturePath(el)
    const order = twins.get(kind) ?? 0

    twins.set(kind, order + 1)

    return [`${kind}#${String(order)}`, el]
  })
}

const LISTS: Record<Aim, (skip: string) => Element[]> = {
  hover: (skip) => hoverables(skip).slice(0, MAX_HOVERS),
  press: (skip) => pressables(skip).slice(0, MAX_PRESSES),
  field: (skip) => usable(FIELDS, `${skip}, ${LAYERS}`).slice(0, MAX_FIELDS),
}

// The names stay valid after a reload: they tell the component and its order, not the element.
export const listAims = (aim: Aim, ignore: readonly string[]) => {
  aimState.targets = new Map(named(LISTS[aim](ignoreSelector(ignore))))

  return [...aimState.targets.keys()]
}

export const aimedElement = (name: string) => aimState.targets.get(name) ?? null

export const watchClick = (el: Element) => {
  aimState.isHit = null

  const note = (event: Event) => {
    aimState.isHit = event.composedPath().includes(el)
  }

  globalThis.addEventListener('click', note, { capture: true, once: true })
}

// The click fell beside the element because the page moved it: a list that came back, a notice that arrived. One that
// is still under the point was covered: pressing again would change nothing.
export const missedAim = (name: string, x: number, y: number) => {
  const el = aimedElement(name)

  if (el === null || !el.isConnected || aimState.isHit !== false) return false


  const box = elementBox(el)

  return x < box.l || x > box.r || y < box.t || y > box.b
}

// Where to put the pointer; null when something covers it, such as a dialog the last press opened.
export const aimAt = (name: string): Point | null => {
  const el = aimedElement(name)

  if (el === null || !el.isConnected) return null


  el.scrollIntoView({ block: 'nearest', inline: 'nearest' })

  const box = elementBox(el)
  const point = { x: (box.l + box.r) / 2, y: (box.t + box.b) / 2 }
  const top = document.elementFromPoint(point.x, point.y)

  return top !== null && (el.contains(top) || top.contains(el)) ? point : null
}
