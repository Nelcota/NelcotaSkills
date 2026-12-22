// Geometry chaos: lists cloned to 40 items, and text zoomed to 200% (WCAG 1.4.4). The zoom sets the root
// font-size to 200%, which grows rem and em text as the browser's font-size setting does, then doubles any text
// that stayed the same because it was set in px: what a text-only zoom does, and what exposes fixed heights.

import { createRepeatMemo, isCollection, outermost, repeatedCount } from '../probe/states.ts'
import { childrenIn, signature } from '../probe/selector.ts'
import { readPage } from '../probe/walk.ts'
import { remember } from './undo.ts'

const DENSE_ITEMS = 40
const MAX_LISTS = 4
const MAX_CLONE_SIZE = 300
const ZOOM_ID = 'nelcota-chaos-zoom'

const lastRepeated = (container: Element) => {
  const children = childrenIn(container)
  const counts = new Map<string, number>()

  for (const child of children) counts.set(signature(child), (counts.get(signature(child)) ?? 0) + 1)

  const common = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0]

  return children.findLast((child) => signature(child) === common) ?? null
}

const cloneOf = (template: Element) => {
  const clone = template.cloneNode(true)

  if (clone instanceof Element) {
    clone.removeAttribute('id')

    for (const el of clone.querySelectorAll('[id]')) el.removeAttribute('id')
  }

  return clone
}

const fill = (container: Element) => {
  const template = lastRepeated(container)

  if (template === null || template.querySelectorAll('*').length > MAX_CLONE_SIZE) return 0


  const clones = Array.from({ length: Math.max(DENSE_ITEMS - repeatedCount(container), 0) }, () => cloneOf(template))

  template.after(...clones)
  remember(() => {
    for (const clone of clones) clone.parentNode?.removeChild(clone)
  })

  return clones.length
}

export const densify = (ignore: readonly string[]) => {
  const model = readPage(ignore)
  const memo = createRepeatMemo()
  const lists = outermost(model.elements.filter((el) => isCollection(el, model, memo))).slice(0, MAX_LISTS)

  return lists.reduce((total, list) => total + fill(list), 0)
}

const textElements = (ignore: readonly string[]) => [...new Set(readPage(ignore).texts.map((node) => node.parentElement).filter((el) => el instanceof HTMLElement))]

const fontSize = (el: Element) => Number.parseFloat(getComputedStyle(el).fontSize)

const doubleFont = (el: HTMLElement, before: number) => {
  const value = el.style.getPropertyValue('font-size')
  const priority = el.style.getPropertyPriority('font-size')

  el.style.setProperty('font-size', `${String(before * 2)}px`, 'important')
  remember(() => el.style.setProperty('font-size', value, priority))
}

// Text that the root font-size did not grow: set in px, or in em under a parent set in px.
const stayedSmall = (el: HTMLElement, before: ReadonlyMap<Element, number>) => fontSize(el) < (before.get(el) ?? 0) * 2 - 0.5

// Every size is read before any is written, so the page recalculates its styles twice instead of once per element.
// Doubling a parent in px no longer spares its children sized in em, but each one is then set to twice its own size:
// what it would have inherited.
export const zoomText = (ignore: readonly string[]) => {
  const elements = textElements(ignore)
  const rootBefore = fontSize(document.documentElement)
  const before = new Map(elements.map((el) => [el, fontSize(el)]))
  const style = document.createElement('style')
  const mount = document.querySelector('head') ?? document.documentElement

  style.id = ZOOM_ID
  style.textContent = `html { font-size: ${String(rootBefore * 2)}px !important; }`
  mount.append(style)
  remember(() => style.remove())

  const small = elements.filter((el) => stayedSmall(el, before))

  for (const el of small) doubleFont(el, before.get(el) ?? 0)


  return elements.length
}
