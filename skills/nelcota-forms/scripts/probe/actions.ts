// Small moves the CLI asks for before it presses real keys or clicks: focus a field, empty it, find where to click.

import { deepActive, deepAll } from './deep.ts'
import { elementOf } from './registry.ts'

type Editable = HTMLInputElement | HTMLTextAreaElement

const isEditable = (el: Element | null): el is Editable => el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement

export const focusKey = (key: number) => {
  const el = elementOf(key)

  if (!(el instanceof HTMLElement)) return false

  el.scrollIntoView({ block: 'center', inline: 'nearest' })
  el.focus()

  return deepActive() === el
}

// Selects the whole value, so the next typed or pasted text replaces it the way a person's Ctrl+A would.
export const selectKey = (key: number) => {
  const el = elementOf(key)

  if (!isEditable(el)) return false

  focusKey(key)
  el.select()

  return true
}

const aim: { hit: boolean | null } = { hit: null }

const watchClick = (el: Element) => {
  aim.hit = null

  const note = (event: Event) => {
    aim.hit = event.composedPath().includes(el)
  }

  globalThis.addEventListener('click', note, { capture: true, once: true })
}

// The center of the element in the viewport, scrolled into view first: where a real click lands.
export const pointOf = (key: number) => {
  const el = elementOf(key)

  if (el === null) return null

  watchClick(el)
  el.scrollIntoView({ block: 'center', inline: 'nearest' })

  const rect = el.getBoundingClientRect()

  return { x: Math.round(rect.left + rect.width / 2), y: Math.round(rect.top + rect.height / 2) }
}

// The click fell beside the element because the page moved it (a clock, a banner or a font that arrived). An element
// that is still under the point was covered or did not take the click: pressing again would change nothing.
export const missedBy = (key: number, x: number, y: number) => {
  const el = elementOf(key)

  if (el === null || !el.isConnected || aim.hit !== false) return false


  const rect = el.getBoundingClientRect()

  return x < rect.left || x > rect.right || y < rect.top || y > rect.bottom
}

// Writes a value the way the browser does, through the element's own prototype: React keeps a copy of the last value
// on the element and ignores an input event when the value was set past it, so its state would stay empty.
const writeValue = (el: HTMLInputElement | HTMLSelectElement, value: string) => {
  const prototype = el instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLSelectElement.prototype

  // The prototype's setter, run on the element itself.
  Reflect.set(prototype, 'value', value, el)
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.dispatchEvent(new Event('change', { bubbles: true }))
}

// Dates, numbers and times take a value in their own format, with nothing to type: it is set and announced.
export const setValue = (key: number, value: string) => {
  const el = elementOf(key)

  if (!(el instanceof HTMLInputElement)) return false

  writeValue(el, value)

  return el.value === value
}

// What autofill and the sample values cannot fill: a required checkbox (terms) and a select left on its empty option.
export const fillRest = (formKey: number) => {
  const root = elementOf(formKey)

  if (root === null) return 0


  let changed = 0

  for (const box of deepAll(root, 'input[type="checkbox"][required]:not(:checked)')) {
    if (box instanceof HTMLInputElement) box.click()

    changed += 1
  }

  for (const select of deepAll(root, 'select')) {
    if (!(select instanceof HTMLSelectElement)) continue

    const option = [...select.options].find((entry) => entry.value !== '' && !entry.disabled)

    if (select.value !== '' || option === undefined) continue

    writeValue(select, option.value)
    changed += 1
  }

  return changed
}
