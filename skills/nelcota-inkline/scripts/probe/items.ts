// One walk over the composed tree collects what the checks measure: icons, text, flex rows and icon boxes.

import { hasOwnText } from './text.ts'
import type { Item, ProbeOptions } from './types.ts'
import { composedChildren, hasArea, isHidden, isSkippedTag, regionOf, walkComposed } from './walk.ts'

// surfaces: cards, panels and media larger than an icon, the content a line can cross between its members.
// fields: the inputs and selects a button beside them has to line up with.
export type Collected = { items: Item[]; rows: Element[]; boxes: Element[]; surfaces: Element[]; fields: Element[]; capped: boolean }

const MAX_ICON = 64
const MAX_ROW_HEIGHT = 96
const MAX_ITEMS = 5000
const ICON_CLASS = /(?:^|[-_\s])icon/i

const isSmall = (el: Element) => {
  const rect = el.getBoundingClientRect()

  return rect.width <= MAX_ICON && rect.height <= MAX_ICON
}

// An icon font or a CSS mask: an empty element named like an icon, with nothing drawn inside.
const isIconFont = (el: Element) => {
  if (!el.hasAttribute('data-icon') && !ICON_CLASS.test(el.getAttribute('class') ?? '')) return false

  if (el.querySelector('svg, img') !== null) return false


  return el.textContent.trim() === '' && isSmall(el)
}

const isFlexRow = (el: Element, style: CSSStyleDeclaration) => {
  if (style.display !== 'flex' && style.display !== 'inline-flex') return false

  if (!style.flexDirection.startsWith('row')) return false

  if (el.getBoundingClientRect().height > MAX_ROW_HEIGHT) return false


  const childCount = composedChildren(el).length

  return childCount >= 2 || (childCount === 1 && hasOwnText(el))
}

const isVisibleColor = (color: string) => color !== 'rgba(0, 0, 0, 0)' && color !== 'transparent'

// A box with something visible around one icon: a button, an avatar, a chip.
export const hasVisibleBox = (style: CSSStyleDeclaration) => {
  if (isVisibleColor(style.backgroundColor)) return true

  if (Number.parseFloat(style.borderTopWidth) > 0 && isVisibleColor(style.borderTopColor)) return true


  return style.boxShadow !== 'none'
}

// An avatar with initials: a small square with a visible box and one to three letters stands where an icon would.
const MAX_INITIALS = 3

// Most elements have children: they are ruled out before their text is gathered or their box measured.
const isMonogram = (el: Element) => {
  if (el.childElementCount > 0) return false


  const text = el.textContent.trim()
  const rect = el.getBoundingClientRect()

  if (text.length === 0 || text.length > MAX_INITIALS || /^\d+$/.test(text)) return false

  if (!isSmall(el) || Math.abs(rect.width - rect.height) > 2) return false


  return hasVisibleBox(getComputedStyle(el))
}

// Letters or a step number in a box that keeps its width whatever they say: wider than the ink it holds. A count
// pill hugs its text instead.
const TILE_SLACK = 2

const holdsItsWidth = (el: Element) => {
  const style = getComputedStyle(el)
  const range = document.createRange()

  range.selectNodeContents(el)

  const room = el.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight)

  return room - range.getBoundingClientRect().width > TILE_SLACK
}

// The initials of an avatar, square or not, straight inside its box or in one more wrapper.
export const isLetterTile = (el: Element): boolean => {
  const text = el.textContent.trim()

  if (text.length === 0 || text.length > MAX_INITIALS || !isSmall(el)) return false


  const [child] = el.children

  if (child !== undefined) return el.childElementCount === 1 && !hasOwnText(el) && isLetterTile(child)


  return hasVisibleBox(getComputedStyle(el)) && holdsItsWidth(el)
}

export const isIcon = (el: Element) => {
  if (el instanceof SVGSVGElement) return el.ownerSVGElement === null && isSmall(el)

  if (el instanceof HTMLImageElement) return isSmall(el)


  return isIconFont(el) || isMonogram(el)
}

const isVisibleNonSvg = (el: Element) => !isSkippedTag(el) && !(el instanceof SVGElement) && !isHidden(el, getComputedStyle(el))

// Non-SVG visible text inside an icon box: ignores <svg><title> and .sr-only labels.
const hasVisibleText = (root: Element): boolean => {
  if (hasOwnText(root)) return true


  const stack = composedChildren(root).filter(isVisibleNonSvg)

  while (stack.length > 0) {
    const child = stack.pop()

    if (child === undefined) continue

    if (hasOwnText(child)) return true

    stack.push(...composedChildren(child).filter(isVisibleNonSvg))
  }

  return false
}

// The icons a box shows: one hidden until it is chosen (the check of an unselected swatch) has no frame to center,
// and its zero box at the corner of the page would read as a huge miss.
export const visibleIconsIn = (el: Element) => [...el.querySelectorAll('svg, img')].filter((icon) => hasArea(icon) && !isHidden(icon, getComputedStyle(icon)))

const isIconBox = (el: Element, style: CSSStyleDeclaration) => {
  const rect = el.getBoundingClientRect()

  if (rect.width > MAX_ICON || Math.abs(rect.width - rect.height) > 2) return false

  if (!hasVisibleBox(style) || hasVisibleText(el)) return false


  return visibleIconsIn(el).length === 1
}

// Pictures and video draw across whatever line they cover, as a card or panel does with its fill or border.
const MEDIA = new Set(['img', 'video', 'canvas', 'picture', 'iframe', 'svg'])

const isSurface = (el: Element, style: CSSStyleDeclaration) => (MEDIA.has(el.localName) || hasVisibleBox(style)) && !isSmall(el)

const isIgnored = (el: Element, options: ProbeOptions) => options.ignore.some((selector) => el.matches(selector))

// A box of no height (or no width) that clips its overflow on that axis shows none of its content: a collapsed
// accordion panel (height: 0; overflow: hidden) still lays its items out, but nobody sees them.
const clipsAllContent = (el: Element, style: CSSStyleDeclaration) => {
  const rect = el.getBoundingClientRect()

  if (rect.height <= 0 && style.overflowY !== 'visible') return true


  return rect.width <= 0 && style.overflowX !== 'visible'
}

// Walk into it (true), skip its subtree (false), or measure it (null).
const triage = (el: Element, style: CSSStyleDeclaration) => {
  if (isHidden(el, style)) return false

  if (!hasArea(el) && clipsAllContent(el, style)) return false

  if (!hasArea(el)) return true


  return null
}

// display: contents draws no box of its own, but its words are drawn: they are measured, and its children walked.
const recordContents = (collected: Collected, el: Element) => {
  if (hasOwnText(el)) collected.items.push({ el, kind: 'text', region: regionOf(el) })


  return true
}

// Records what the element is; an icon is measured whole, so its subtree is skipped.
const record = (collected: Collected, el: Element, style: CSSStyleDeclaration) => {
  if (isIcon(el)) {
    collected.items.push({ el, kind: 'icon', region: regionOf(el) })

    return false
  }

  if (hasOwnText(el)) collected.items.push({ el, kind: 'text', region: regionOf(el) })

  if (isFlexRow(el, style)) collected.rows.push(el)

  if (isIconBox(el, style)) collected.boxes.push(el)

  if (isSurface(el, style)) collected.surfaces.push(el)

  if (el.matches('input, select')) collected.fields.push(el)


  return true
}

const visitor = (collected: Collected, options: ProbeOptions) => (el: Element) => {
  if (collected.items.length >= MAX_ITEMS) {
    collected.capped = true

    return false
  }

  if (isSkippedTag(el) || isIgnored(el, options)) return false


  const style = getComputedStyle(el)

  if (style.display === 'contents' && !isHidden(el, style)) return recordContents(collected, el)


  const decided = triage(el, style)

  return decided ?? record(collected, el, style)
}

export const collect = (root: Element, options: ProbeOptions): Collected => {
  const collected: Collected = { items: [], rows: [], boxes: [], surfaces: [], fields: [], capped: false }

  walkComposed(root, visitor(collected, options))

  return collected
}
