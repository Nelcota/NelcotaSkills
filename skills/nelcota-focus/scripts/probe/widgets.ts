// The controls that open something (a dialog, a menu, a popover) and what they opened, for the CLI's key presses.

import { deepActive } from './seen.ts'
import { elementOf, keyOf } from './registry.ts'
import { selectorOf } from './selector.ts'
import type { Opened, OpenedKind } from './types.ts'

const OPENED = 'dialog[open], [popover]:popover-open, [role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [aria-modal="true"]'
const TRIGGERS = '[aria-haspopup]:not([aria-haspopup="false"]), [aria-expanded], [commandfor], [popovertarget]'
export const ITEMS = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [role="menuitem"], [role="option"]'
// The audit presses keys on this many openers at most: each one costs a page load.
const MAX_TRIGGERS = 12

export const isShownBox = (el: Element) => {
  const rect = el.getBoundingClientRect()

  return rect.width > 0 && rect.height > 0 && el.checkVisibility({ visibilityProperty: true })
}

export const safeAll = (selector: string) => {
  try {
    return [...document.querySelectorAll(selector)]
  } catch {
    return []
  }
}

const triggerList = (extra: string[]) => {
  const all = [...safeAll(TRIGGERS), ...extra.flatMap(safeAll)].filter((el) => el instanceof HTMLElement && !el.matches(':disabled') && isShownBox(el))

  return [...new Set(all)].slice(0, MAX_TRIGGERS)
}

export const isOpener = (el: Element, extra: string[]) => el.matches(TRIGGERS) || extra.flatMap(safeAll).includes(el)

export const triggerCount = (extra: string[]) => triggerList(extra).length

// The index-th opener, keyed: the CLI reloads the page between openers, so it names them by position.
export const triggerAt = (extra: string[], index: number) => {
  const el = triggerList(extra)[index]

  return el === undefined ? 0 : keyOf(el)
}

const LAYER_POSITIONS = new Set(['fixed', 'absolute'])
// A page with more elements than this is scanned only this far for layers.
const LAYER_SCAN_LIMIT = 6000

// An opener that sets no role still shows a layer: a fixed overlay, an absolute dropdown.
const isLayer = (el: Element) => LAYER_POSITIONS.has(getComputedStyle(el).position)

// Everything shown that could be what an opener opened, in document order, so an outer layer comes before its parts.
export const openKeys = () => {
  const layers = [...document.body.querySelectorAll('*')].slice(0, LAYER_SCAN_LIMIT).filter(isLayer)
  const shown = new Set([...safeAll(OPENED), ...layers])

  return [...document.body.querySelectorAll('*')].filter((el) => shown.has(el) && isShownBox(el)).map(keyOf)
}

// What the trigger says about its own state: a click that changes nothing at all did not work.
export const stateOf = (key: number) => {
  const el = elementOf(key)

  if (el === null) return ''


  return [el.getAttribute('aria-expanded') ?? '', ...openKeys().map(String)].join(',')
}

const targetOf = (trigger: Element) => {
  const id = trigger.getAttribute('commandfor') ?? trigger.getAttribute('popovertarget') ?? trigger.getAttribute('aria-controls')

  return id === null ? null : document.getElementById(id)
}

// Most of the screen under a fixed layer: an overlay that blocks the page, whatever its markup says.
const MODAL_COVER = 0.8

const coversScreen = (el: Element) => {
  const rect = el.getBoundingClientRect()

  return getComputedStyle(el).position === 'fixed' && rect.width * rect.height >= innerWidth * innerHeight * MODAL_COVER
}

const MENU_POPUPS = new Set(['true', 'menu', 'listbox'])

const isMenu = (el: Element, popup: string) =>
  MENU_POPUPS.has(popup) || el.matches('[role="menu"], [role="listbox"]') || el.querySelector('[role="menuitem"], [focusgroup~="menu"]') !== null

// What opened, from its own markup first, then from what its opener announced in aria-haspopup.
const kindOf = (el: Element, trigger: Element): OpenedKind => {
  if (el.matches(':modal, [aria-modal="true"]') || coversScreen(el)) return 'modal'


  const popup = trigger.getAttribute('aria-haspopup') ?? ''

  if (el.matches('dialog, [role="dialog"], [role="alertdialog"]') || popup === 'dialog') return 'dialog'

  if (isMenu(el, popup)) return 'menu'


  return 'popup'
}

const describe = (el: Element, trigger: Element): Opened => {
  const kind = kindOf(el, trigger)

  return {
    key: keyOf(el),
    sel: selectorOf(el),
    kind,
    native: kind === 'modal' ? el.matches('dialog:modal') : el.matches('dialog, [popover]'),
    items: el.querySelectorAll(ITEMS).length,
  }
}

// What the trigger opened: its declared target when it is now shown, else the first newly shown container.
export const openedBy = (key: number, before: number[]): Opened | null => {
  const trigger = elementOf(key)

  if (trigger === null) return null


  const target = targetOf(trigger)

  if (target !== null && isShownBox(target)) return describe(target, trigger)


  const fresh = openKeys().find((open) => !before.includes(open))
  const el = fresh === undefined ? null : elementOf(fresh)

  return el === null ? null : describe(el, trigger)
}

export const isOpen = (key: number) => {
  const el = elementOf(key)

  if (el === null || !el.isConnected || !isShownBox(el)) return false

  if (el instanceof HTMLDialogElement) return el.open


  return !el.hasAttribute('popover') || el.matches(':popover-open')
}

export const isInside = (key: number) => {
  const container = elementOf(key)
  const active = deepActive()

  return container !== null && active !== null && container.contains(active)
}

// 0 when nothing is focused: focus fell back to the page.
export const activeKey = () => {
  const active = deepActive()

  return active === null ? 0 : keyOf(active)
}

export const focusKey = (key: number) => {
  const el = elementOf(key)

  if (el instanceof HTMLElement || el instanceof SVGElement) el.focus()
}

// Focus on the first item of a container, so its own keys can be tested even when opening it left focus outside.
export const focusFirstIn = (key: number) => {
  const first = elementOf(key)?.querySelector(ITEMS)

  if (first instanceof HTMLElement || first instanceof SVGElement) first.focus()
}

export const selectorOfKey = (key: number) => {
  const el = elementOf(key)

  return el === null ? '' : selectorOf(el)
}
