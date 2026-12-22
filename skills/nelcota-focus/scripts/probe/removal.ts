// Controls that remove their own item (a cart line, a table row), and where focus stands among the tab stops.

import { keyOf } from './registry.ts'
import { deepActive } from './seen.ts'
import { selectorOf } from './selector.ts'
import type { Place, Removers } from './types.ts'
import { isShownBox, ITEMS, safeAll } from './widgets.ts'

const isPressable = (el: Element) => el instanceof HTMLElement && !el.matches(':disabled') && el.closest('[inert]') === null && isShownBox(el)

const matchesOf = (selector: string) => safeAll(selector).filter(isPressable)

export const matchCount = (selector: string) => matchesOf(selector).length

// The key of the first or the last match on screen; 0 when there is none.
export const matchKey = (selector: string, which: 'first' | 'last') => {
  const el = matchesOf(selector).at(which === 'first' ? 0 : -1)

  return el === undefined ? 0 : keyOf(el)
}

// Where focus is among the tab stops of the page, by position: a redrawn list has new elements in the same places.
export const placeOfFocus = (): Place => {
  const stops = safeAll(ITEMS).filter((el) => isPressable(el) && !el.matches('[tabindex^="-"]'))
  const active = deepActive()

  return { index: active === null ? -1 : stops.indexOf(active), count: stops.length }
}

const REMOVE_NAME = /^(?:remove|delete|discard|remover|excluir|apagar|deletar|descartar|eliminar|borrar|quitar|supprimer)(?![\p{L}])|^[×✕✖✗🗑]/iu
const ITEM = 'li, tr, article, [role="listitem"], [role="row"]'
const MAX_LISTED = 3

const spokenName = (el: Element) => (el.getAttribute('aria-label') ?? (el.textContent.trim() === '' ? (el.getAttribute('title') ?? '') : el.textContent)).trim()

// Buttons that say they remove something, inside an item of a list. They are named in the report, never pressed unasked.
export const removers = (): Removers => {
  const found = safeAll('button, [role="button"]').filter((el) => isPressable(el) && el.closest(ITEM) !== null && REMOVE_NAME.test(spokenName(el)))

  return { n: found.length, els: found.slice(0, MAX_LISTED).map(selectorOf) }
}
