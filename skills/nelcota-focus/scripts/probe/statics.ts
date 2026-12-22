// What the Tab key can never show: things that look clickable but take no focus, and tabindex above zero.

import { boxOf } from './geometry.ts'
import { keyOf } from './registry.ts'
import { selectorOf } from './selector.ts'
import type { StaticFinding } from './types.ts'

const INTERACTIVE = 'a[href], button, input, select, textarea, summary, label, iframe, [contenteditable=""], [contenteditable="true"], audio[controls], video[controls]'
const FOCUSABLE = `${INTERACTIVE}, [tabindex]`
// A page with more elements than this is scanned only this far: the audit must stay fast.
const SCAN_LIMIT = 50_000

// Through open shadow roots: a card inside a web component is clicked like any other.
const elementsIn = (root: ParentNode): Element[] => [...root.querySelectorAll('*')].flatMap((el) => (el.shadowRoot === null ? [el] : [el, ...elementsIn(el.shadowRoot)]))

const hasPointer = (el: Element | null) => el !== null && getComputedStyle(el).cursor === 'pointer'

const isOnScreen = (el: Element) => {
  const rect = el.getBoundingClientRect()

  return rect.width > 0 && rect.height > 0 && el.checkVisibility({ visibilityProperty: true })
}

// The outermost element that shows a hand cursor and that no Tab press can reach: its children inherit the cursor.
const isUnreachable = (el: HTMLElement) => {
  if (el.tabIndex >= 0 || !hasPointer(el) || hasPointer(el.parentElement)) return false

  if (el.closest(INTERACTIVE) !== null || el.closest('[inert]') !== null) return false


  return el.querySelector(FOCUSABLE) === null && isOnScreen(el)
}

const staticBox = (el: Element) => boxOf(el.getBoundingClientRect(), scrollX, scrollY)


const unreachable = (elements: Element[]): StaticFinding[] =>
  elements
    .filter((el): el is HTMLElement => el instanceof HTMLElement && isUnreachable(el))
    .map((el) => ({ rule: 'unreachable', key: keyOf(el), sel: selectorOf(el), cause: `<${el.localName}> that Tab cannot reach`, box: staticBox(el) }))

const positiveTabindex = (elements: Element[]): StaticFinding[] =>
  elements
    .filter((el) => el.hasAttribute('tabindex') && el instanceof HTMLElement && el.tabIndex > 0)
    .map((el) => ({ rule: 'positive-tabindex', key: keyOf(el), sel: selectorOf(el), cause: `tabindex="${el.getAttribute('tabindex') ?? ''}"`, box: staticBox(el) }))

export const statics = (scope: string): StaticFinding[] => {
  const root = document.querySelector(scope)

  if (root === null) return []


  const elements = elementsIn(root).slice(0, SCAN_LIMIT)

  return [...unreachable(elements), ...positiveTabindex(elements)]
}
