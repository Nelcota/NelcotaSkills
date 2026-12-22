// The forms on the page and every field a person fills in, with the name a screen reader reads and what it asks for.

import { byId, containsAcross, deepAll, parentAcross } from './deep.ts'
import { kindFromSources, resolveForm } from './kinds.ts'
import { keyOf } from './registry.ts'
import { selectorOf } from './selector.ts'
import type { Box, Field, Form, NameSource } from './types.ts'

const FIELD_SELECTOR = 'input, select, textarea'
// Types nobody types into: buttons, hidden values and controls that need no keyboard or autofill.
const SKIPPED_TYPES = new Set(['hidden', 'submit', 'button', 'reset', 'image', 'file', 'range', 'color', 'checkbox', 'radio'])
const SUBMIT_SELECTOR = 'button:not([type]), button[type="submit"], input[type="submit"], input[type="image"]'

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement

const isControl = (el: Element): el is Control => el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement

// A disabled control (on its own or through a disabled fieldset) and a read-only one take no typing and no autofill:
// a city the page fills from the CEP is the page's, not the person's.
const isReadOnly = (el: Control) => !(el instanceof HTMLSelectElement) && el.readOnly

const isFillable = (el: Control) => !(el instanceof HTMLInputElement && SKIPPED_TYPES.has(el.type)) && !el.matches(':disabled') && !isReadOnly(el)

const textOfIds = (el: Element, ids: string) =>
  ids
    .split(/\s+/)
    .map((id) => byId(el, id)?.textContent ?? '')
    .join(' ')
    .replaceAll(/\s+/g, ' ')
    .trim()

const SKIPPED_IN_NAME = new Set(['input', 'select', 'textarea', 'button', 'script', 'style'])

// The text a label gives the name, as browsers read it: an image counts by its alt, hidden text does not, and the
// control inside the label (a select's options would read as the label) is left out.
const nameText = (node: Node): string => {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? ''

  if (!(node instanceof Element) || SKIPPED_IN_NAME.has(node.localName) || !node.checkVisibility()) return ''

  if (node instanceof HTMLImageElement) return node.alt


  return [...node.childNodes].map(nameText).join(' ')
}

const labelText = (label: HTMLLabelElement) => [...label.childNodes].map(nameText).join(' ').replaceAll(/\s+/g, ' ').trim()

const labelsOf = (el: Control) => [...(el.labels ?? [])].map(labelText).filter((text) => text !== '').join(' ')

// The accessible name in the order browsers compute it, with a placeholder as the last, weakest source.
export const nameOf = (el: Control): { label: string; from: NameSource } => {
  const candidates: [() => string, NameSource][] = [
    [() => textOfIds(el, el.getAttribute('aria-labelledby') ?? ''), 'aria'],
    [() => (el.getAttribute('aria-label') ?? '').trim(), 'aria'],
    [() => labelsOf(el), 'label'],
    [() => el.title.trim(), 'title'],
    [() => (el instanceof HTMLSelectElement ? '' : el.placeholder.trim()), 'placeholder'],
  ]

  for (const [read, from] of candidates) {
    const label = read()

    if (label !== '') return { label, from }
  }

  return { label: '', from: 'none' }
}

// What a screen reader adds after the name: aria-describedby, and aria-errormessage while the field is invalid.
export const descriptionOf = (el: Element) => {
  const described = textOfIds(el, el.getAttribute('aria-describedby') ?? '')
  const invalid = el.getAttribute('aria-invalid') === 'true'
  const error = invalid ? textOfIds(el, el.getAttribute('aria-errormessage') ?? '') : ''

  return `${described} ${error}`.trim()
}

export const boxOfElement = (el: Element): Box => {
  const rect = el.getBoundingClientRect()

  return { x: Math.round(rect.left + scrollX), y: Math.round(rect.top + scrollY), w: Math.round(rect.width), h: Math.round(rect.height) }
}

// Pushed out of the page's left or top edge, where nobody can scroll to it: the usual way to hide a honeypot.
const isOffPage = (rect: DOMRect) => rect.right + scrollX <= 0 || rect.bottom + scrollY <= 0

const isShown = (el: Element) => {
  const rect = el.getBoundingClientRect()

  if (rect.width <= 2 || rect.height <= 2 || isOffPage(rect)) return false

  if (el.closest('[aria-hidden="true"], [inert]') !== null) return false


  return el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
}

const typeOf = (el: Control) => (el instanceof HTMLInputElement ? el.type : el.localName)

const sourcesOf = (el: Control, label: string) => {
  const placeholder = el instanceof HTMLSelectElement ? '' : el.placeholder

  return [label, el.name, el.id, placeholder]
}

const fieldOf = (el: Control, form: number): Field => {
  const { label, from } = nameOf(el)
  const style = getComputedStyle(el)

  return {
    key: keyOf(el),
    form,
    sel: selectorOf(el),
    tag: el.localName,
    type: typeOf(el),
    inputmode: el.getAttribute('inputmode') ?? '',
    autocomplete: el.getAttribute('autocomplete') ?? '',
    label,
    nameFrom: from,
    kind: kindFromSources(sourcesOf(el, from === 'placeholder' ? '' : label)),
    fontSize: Number.parseFloat(style.fontSize),
    maxLength: el instanceof HTMLSelectElement ? -1 : el.maxLength,
    shown: isShown(el),
    lang: (el.closest('[lang]')?.getAttribute('lang') ?? '').toLowerCase(),
    box: boxOfElement(el),
  }
}

const holdsButton = (root: Element) => deepAll(root, 'button, [role="button"], input[type="submit"]').length > 0

// The first ancestor of the first control, up to the body, for which the test holds.
const climb = (start: Element, test: (root: Element) => boolean) => {
  let root = start

  for (let parent = parentAcross(root); root !== document.body && !test(root) && parent !== null; parent = parentAcross(root)) root = parent


  return root
}

// Fields outside any <form> are grouped by the nearest ancestor that holds a button: the search box in the header and
// the fields of the main card are two groups. A group inside another (a field next to a "show password" button) joins
// the outer one.
const looseGroups = (controls: Control[]) => {
  const byRoot = new Map<Element, Control[]>()

  for (const el of controls) {
    const root = climb(parentAcross(el) ?? document.body, holdsButton)

    byRoot.set(root, [...(byRoot.get(root) ?? []), el])
  }

  const roots = [...byRoot.keys()]

  const outerOf = (root: Element) => roots.find((other) => other !== root && containsAcross(other, root)) ?? root

  const merged = new Map<Element, Control[]>()

  for (const [root, list] of byRoot) merged.set(outerOf(root), [...(merged.get(outerOf(root)) ?? []), ...list])



  return [...merged.entries()]
}

const submitOf = (root: Element) => {
  const [native] = deepAll(root, SUBMIT_SELECTOR)

  if (native !== undefined) return keyOf(native)


  const buttons = deepAll(root, 'button, [role="button"], a.button, a.btn').filter(isShown)
  const last = buttons.at(-1)

  return last === undefined ? null : keyOf(last)
}

const formOf = (root: Element, controls: Control[]): { form: Form; fields: Field[] } => {
  const key = keyOf(root)
  const fields = controls.map((el) => fieldOf(el, key))
  const kinds = resolveForm(fields.map((field) => field.kind))
  const resolved = fields.map((field, index) => ({ ...field, kind: kinds[index] ?? null }))

  const realSubmit = deepAll(root, SUBMIT_SELECTOR).length > 0

  return { form: { key, sel: selectorOf(root), native: root instanceof HTMLFormElement, submit: submitOf(root), realSubmit, fields: resolved.map((field) => field.key) }, fields: resolved }
}

const controlsIn = (scope: Element) => deepAll(scope, FIELD_SELECTOR).filter(isControl).filter(isFillable)

export const collect = (scope: string): { forms: Form[]; fields: Field[] } => {
  const root = document.querySelector(scope)

  if (root === null) return { forms: [], fields: [] }


  const controls = controlsIn(root)
  const byForm = new Map<HTMLFormElement, Control[]>()
  const loose: Control[] = []

  for (const el of controls) {
    if (el.form === null) loose.push(el)

    if (el.form !== null) byForm.set(el.form, [...(byForm.get(el.form) ?? []), el])
  }

  const groups = [...byForm.entries()].map(([form, list]) => formOf(form, list))
  const all = [...groups, ...looseGroups(loose).map(([group, list]) => formOf(group, list))]

  return { forms: all.map((group) => group.form), fields: all.flatMap((group) => group.fields) }
}
