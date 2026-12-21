// Controls built by hand that Tab does reach: focus alone says nothing about Enter and Space, so the CLI presses them.

import { deepActive } from './seen.ts'
import { keyOf } from './registry.ts'
import { selectorOf } from './selector.ts'
import type { Handmade } from './types.ts'
import { isOpener, isShownBox } from './widgets.ts'

const NATIVE = 'a[href], area[href], button, input, select, textarea, summary, iframe, object, embed, audio, video, [contenteditable=""], [contenteditable="true"]'
const FOCUSABLE_INSIDE = `${NATIVE}, [tabindex]`
// Other roles (a tab, an option, a slider, a grid) have keys of their own, and Enter may rightly do nothing.
const PRESSED_ROLES = new Set(['button', 'link', 'checkbox', 'switch'])

const isUsable = (el: Element) => el.closest('[inert], [aria-disabled="true"]') === null && isShownBox(el)

// With no role, a focusable box around other controls is a container, such as a scroll area.
const isControl = (el: Element, role: string) => (role === '' ? el.querySelector(FOCUSABLE_INSIDE) === null : PRESSED_ROLES.has(role))

export const handmade = (openers: boolean, extra: string[]): Handmade[] =>
  [...document.querySelectorAll('[tabindex]')]
    .filter((el): el is HTMLElement => el instanceof HTMLElement && el.tabIndex >= 0 && !el.matches(NATIVE))
    .map((el) => ({ el, role: el.getAttribute('role') ?? '' }))
    .filter(({ el, role }) => isControl(el, role) && isUsable(el) && !(openers && isOpener(el, extra)))
    .map(({ el, role }) => ({ key: keyOf(el), sel: selectorOf(el), role }))

const answer: { seen: boolean; focus: Element | null } = { seen: false, focus: null }

const heard = () => {
  answer.seen = true
}

// A handler that acts on a key almost always claims it; read after every listener has run.
const checkClaimed = (event: Event) => {
  setTimeout(() => {
    if (event.defaultPrevented) heard()
  })
}

// From here on, anything the page does counts as an answer: a click, a claimed key, a change in the document.
export const watchAnswer = () => {
  answer.seen = false
  answer.focus = deepActive()
  addEventListener('click', heard, true)
  addEventListener('keydown', checkClaimed, true)
  addEventListener('keyup', checkClaimed, true)
  new MutationObserver(heard).observe(document, { subtree: true, childList: true, attributes: true, characterData: true })
}

export const hasAnswered = () => answer.seen || deepActive() !== answer.focus
