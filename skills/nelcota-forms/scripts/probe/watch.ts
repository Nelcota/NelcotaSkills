// What the page did after a submit: submit events, native validation, field values and the text that appeared.

import { allTrees, byId, containsAcross, deepActive, deepAll, parentAcross } from './deep.ts'
import { descriptionOf } from './fields.ts'
import { elementOf, keyOf } from './registry.ts'
import { idIn } from './selector.ts'
import type { FieldState, NewText, Watched } from './types.ts'

const OVERLAY_PREFIX = 'nelcota-forms-'
// Error text further than this from every field is a message for the whole form, not for one field.
const NEAR = 160
// A form with more elements than this is scanned only this far: the audit must stay fast.
const TEXT_LIMIT = 8000
// Where a form's messages show besides the form itself: live regions, dialogs and toasts.
const MESSAGE_REGIONS = '[role="alert"], [role="status"], [aria-live]:not([aria-live="off"]), output, dialog, [role="dialog"], [role="alertdialog"]'
const CONTROL_SELECTOR = 'input:not([type="hidden"]), select, textarea'

const watched: Watched = { submits: 0, navigations: 0, invalids: [] }
const listening = new WeakSet<Node>()
const textsBefore = new WeakMap<Element, string>()

const onSubmit = (event: Event) => {
  watched.submits += 1

  // The page's own handlers ran first (this listener is the last in the bubble path). A submit nobody stopped would
  // leave the page: it is counted, then stopped, so the audit stays on the page and nothing reaches a server.
  if (event.defaultPrevented) return

  watched.navigations += 1
  event.preventDefault()
}

const onInvalid = (event: Event) => {
  const target = event.target

  if (target instanceof Element) watched.invalids.push(target.getAttribute('name') ?? idIn(target))
}

export const watch = () => {
  watched.submits = 0
  watched.navigations = 0
  watched.invalids = []

  // Neither event leaves the shadow root of its form. The window comes last on the page itself.
  for (const tree of allTrees()) {
    if (listening.has(tree)) continue

    listening.add(tree)
    ;(tree === document ? globalThis : tree).addEventListener('submit', onSubmit)
    tree.addEventListener('invalid', onInvalid, true)
  }
}

export const seen = (): Watched => ({ ...watched, invalids: [...watched.invalids] })

const ownText = (el: Element) =>
  [...el.childNodes]
    .filter((node) => node.nodeType === Node.TEXT_NODE)
    .map((node) => node.textContent ?? '')
    .join(' ')
    .replaceAll(/\s+/g, ' ')
    .trim()

const isVisibleText = (el: Element) => {
  if (el.closest(`[id^="${OVERLAY_PREFIX}"]`) !== null) return false

  if (el.localName === 'script' || el.localName === 'style' || el.localName === 'option') return false


  const rect = el.getBoundingClientRect()

  return rect.width > 0 && rect.height > 0 && el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
}

// Elements a field names as its description or error message, wherever they are on the page.
const describedBy = (formKey: number) => {
  const root = elementOf(formKey)

  if (root === null) return []


  return deepAll(root, CONTROL_SELECTOR).flatMap((control) => {
    const ids = `${control.getAttribute('aria-describedby') ?? ''} ${control.getAttribute('aria-errormessage') ?? ''}`.split(/\s+/)

    return ids.flatMap((id) => byId(control, id) ?? [])
  })
}

// Where a form's messages can be: the form, the regions a page announces messages in, and what its fields point at.
// Text anywhere else (a clock, a carousel, a chat widget) is not the form's answer.
const regionsOf = (formKey: number) => {
  const root = elementOf(formKey)

  return [...(root === null ? [] : [root]), ...deepAll(document, MESSAGE_REGIONS), ...describedBy(formKey)]
}

const textElements = (formKey: number) => {
  const found = new Set<Element>()

  for (const region of regionsOf(formKey)) {
    for (const el of [region, ...deepAll(region, '*')]) {
      if (found.size >= TEXT_LIMIT) break

      found.add(el)
    }
  }

  return [...found].filter((el) => ownText(el) !== '' && isVisibleText(el))
}

export const markTexts = (formKey: number) => {
  for (const el of textElements(formKey)) textsBefore.set(el, ownText(el))
}

const gap = (a: DOMRect, b: DOMRect) => {
  const dx = Math.max(a.left - b.right, b.left - a.right, 0)
  const dy = Math.max(a.top - b.bottom, b.top - a.bottom, 0)

  return Math.hypot(dx, dy)
}

const nearestControl = (el: Element) => {
  const rect = el.getBoundingClientRect()
  let best: { control: Element; distance: number } | null = null

  // Every control competes, checkboxes and radios too: a message next to the terms checkbox belongs to it, not to
  // the password field above, even though the audit does not judge checkboxes.
  // A control that is not drawn has an empty box at the page's corner: it is near nothing.
  const drawn = deepAll(document, CONTROL_SELECTOR).filter((control) => control.getBoundingClientRect().width > 0)

  for (const control of drawn) {
    const distance = gap(rect, control.getBoundingClientRect())

    if (distance <= NEAR && (best === null || distance < best.distance)) best = { control, distance }
  }

  return best?.control ?? null
}

const ancestorsOf = (el: Element) => {
  const list: Element[] = []

  for (let node = parentAcross(el); node !== null && node !== document.body; node = parentAcross(node)) list.push(node)


  return list
}

// A control that names the text as its description, or the control of the label that holds it.
const declaredOwner = (el: Element) => {
  const ids = [el, ...ancestorsOf(el)].map(idIn).filter((id) => id !== '')

  for (const control of deepAll(document, CONTROL_SELECTOR)) {
    const refs = `${control.getAttribute('aria-describedby') ?? ''} ${control.getAttribute('aria-errormessage') ?? ''}`.split(/\s+/)

    if (ids.some((id) => refs.includes(id))) return control
  }

  return el.closest('label')?.control ?? null
}

// The field a text belongs to: declared first, then the nearest control. A text that belongs to a control the audit
// does not judge (a checkbox) belongs to no field.
const ownerField = (el: Element, fields: number[]) => {
  const owner = declaredOwner(el) ?? nearestControl(el)

  if (owner === null) return null


  const key = keyOf(owner)

  return fields.includes(key) ? key : null
}

// The field names this text: it sits in one of its labels, or in an element its aria-describedby or
// aria-errormessage points at. Read after the submit, since a page may add the message inside the label.
const labelElementsOf = (field: Element) => (field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement ? [...(field.labels ?? [])] : [])

const pointedAt = (field: Element) =>
  ['aria-describedby', 'aria-errormessage', 'aria-labelledby']
    .flatMap((name) => (field.getAttribute(name) ?? '').split(/\s+/))
    .flatMap((id) => byId(field, id) ?? [])

const namesText = (key: number | null, el: Element) => {
  const field = key === null ? null : elementOf(key)

  if (field === null) return false


  return [...labelElementsOf(field), ...pointedAt(field)].some((holder) => holder.contains(el))
}

// Visible text of the form that was not there, or read differently, when markTexts() ran.
export const newTexts = (formKey: number, fields: number[]): NewText[] =>
  textElements(formKey)
    .filter((el) => textsBefore.get(el) !== ownText(el))
    .map((el) => {
      const field = ownerField(el, fields)

      return { key: keyOf(el), text: ownText(el), field, linked: namesText(field, el) }
    })

const valueOf = (el: Element) => (el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement ? el.value : '')

const messageOf = (el: Element) => (el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement ? el.validationMessage : '')

export const states = (fields: number[]): FieldState[] =>
  fields.flatMap((key) => {
    const el = elementOf(key)

    if (el === null) return []


    return [{ key, value: valueOf(el), invalid: el.getAttribute('aria-invalid') === 'true', description: descriptionOf(el), message: messageOf(el) }]
  })

// The focused element, through open shadow roots, as a key; null when focus is on the page itself.
export const activeKey = () => {
  const active = deepActive()

  if (active === null || active === document.body) return null


  return keyOf(active)
}

// Focus sits on one of these texts or on an element that holds one: a focused error summary holds its messages.
export const focusOnTexts = (keys: number[]) => {
  const active = deepActive()

  if (active === null || active === document.body) return false


  return keys.some((key) => {
    const el = elementOf(key)

    return el !== null && containsAcross(active, el)
  })
}
