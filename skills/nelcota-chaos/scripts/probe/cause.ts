// Root causes: from a broken element up to the one declaration that lets it break, read from computed styles.
// Forty broken rows usually share one cause, so the report lists the cause once.

import { elementBox, widthOf } from './geometry.ts'
import { cached } from './memo.ts'
import { signaturePath } from './selector.ts'
import type { CauseKind } from './types.ts'
import { composedChildren, composedParent, styleOf, type PageModel } from './walk.ts'

export type CauseRef = { kind: CauseKind; el: Element; prop?: string; is?: string }

// The structural fix for each cause, in CSS and in Tailwind. Kept short: references/anti-patterns.md explains each.
export const FIXES: Record<CauseKind, string> = {
  'flex-min-width': 'min-width: 0 on this flex item (min-w-0), then let its text wrap (overflow-wrap: break-word)',
  'grid-track-min': 'minmax(0, 1fr) instead of 1fr for the track, or min-width: 0 on the item (min-w-0)',
  'no-wrap-row': 'flex-wrap: wrap on the row (flex-wrap), or move extra actions into a menu at this width',
  'unbreakable-text': 'overflow-wrap: break-word on the text (break-words), with min-width: 0 if it is a flex item; not anywhere on a shared ancestor',
  'nowrap-text': 'drop white-space: nowrap, or pair it with min-width: 0 and text-overflow: ellipsis plus a title',
  'fixed-width': 'max-width: 100% (max-w-full) or a flexible width instead of a fixed one',
  'wide-content': 'wrap it in its own overflow-x: auto container (overflow-x-auto) so only it scrolls',
  'offscreen-position': 'keep the positioned box inside its container (inset-inline-end: 0) or move it to the top layer',
  'fixed-height': 'min-height instead of height (min-h-*), so the box grows with its text',
  'max-height-clip': 'let the box scroll (overflow-y: auto) or raise max-height; never cut text off',
  'clip-without-ellipsis': 'let the text wrap (break-words); if it must stay on one line and is not critical, add ellipsis and a title',
  'critical-truncated': 'never truncate this value: let it wrap (break-words) or give it its own line',
  'ancestor-clip': 'render the popup in the top layer (popover, dialog) or a portal, outside the overflow container',
  overlap: 'remove the fixed size or offset that lets one element run into the other; let the container grow',
  'wrapping-control': 'give the labels room: flex-wrap on the row, or icon-only controls with aria-label at this width',
  'breakable-word': 'overflow-wrap: break-word (break-words) instead of anywhere or break-all, so a short text keeps its width; white-space: nowrap and flex-shrink: 0 on a prefix, suffix or unit',
  'squeezed-affix': 'white-space: nowrap and flex-shrink: 0 on the prefix or suffix (whitespace-nowrap shrink-0), min-width: 0 on the field',
  'no-image-fallback': 'show a fallback when the image fails (initials or a placeholder) and hide the broken image',
  'no-empty-state': 'render an explicit empty state (what is missing and what to do) when the list has no items',
  'no-error-state': 'catch the failure and show an error message with a retry action',
  'endless-loading': 'end the loading state on error and timeout too (finally), then show the error',
  'blank-screen': 'an error boundary or fallback UI around the data, never an empty page',
  'raw-value': 'format missing values (a dash, "Not set", or hide the field) instead of printing them raw',
  'no-submit-lock': 'disable the control (disabled and aria-busy) from the click until the request settles',
  'small-target': 'at least 24×24px with padding or a larger hit area (44×44px is better for touch), or 24px between targets',
  'low-contrast': 'darken the text or lighten the background, at the token, to 4.5:1 (3:1 for large text)',
  'contrast-review': 'text over an image or gradient: measure with nelcota-contrast and review the pixels before changing the background',
  'unreserved-space': 'reserve the space before the data arrives: a skeleton of the same size, min-height or aspect-ratio',
  'unsized-media': 'width and height attributes (with height: auto in CSS) or aspect-ratio, so the space is there before the file',
  'font-swap': 'a fallback @font-face with the size of the web font (size-adjust, ascent-override), or font-display: optional, and preload the font',
  'late-message': 'keep one line free for the message under the field (min-height), or show it where it pushes nothing',
  'label-size': 'keep the width of the longest label: stack the labels in one grid cell and hide the others with visibility: hidden, or min-width',
  'state-size': 'the same size in every state: a transparent border that only changes color, an outline or box-shadow, a hidden bold copy of the label',
  'digit-size': 'font-variant-numeric: tabular-nums (tabular-nums), and min-width in ch for the longest value it can reach',
  'content-collapse': 'keep the old content on screen while the new one loads, and replace it when it arrives',
  'scroll-lock': 'scrollbar-gutter: stable on html, or padding for the scrollbar while the page is locked',
  'masked-overflow': 'remove overflow-x: hidden from the page wrapper and fix the element that overflows',
  'uncaught-error': 'handle the failure where it is thrown (see the message); an uncaught error stops the screen',
  'hydration-mismatch': 'render the same markup on server and client (move browser-only values into an effect)',
  'logged-error': 'see the message: a logged error usually hides a failure the screen does not show',
}

const MAX_TEXT_NODES = 60

// A word this long, with no break opportunity, cannot wrap: e-mails, URLs, tokens.
export const LONG_WORD = 20

export const isFlexRow = (style: CSSStyleDeclaration) => style.display.includes('flex') && !style.flexDirection.startsWith('column')

const CONTROL = 'button, a, input, select, [role="button"], [role="tab"], [role="link"]'

const isControl = (el: Element) => el.matches(CONTROL) || (el.childElementCount === 1 && el.firstElementChild?.matches(CONTROL) === true)

// A toolbar: most of its items are controls, which cannot shrink below their label.
const isControlRow = (row: Element) => {
  const items = composedChildren(row)

  return items.length >= 2 && items.filter(isControl).length / items.length >= 0.6
}

const descendantTexts = (el: Element) => {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  const texts: Text[] = []

  while (texts.length < MAX_TEXT_NODES && walker.nextNode() !== null) {
    if (walker.currentNode instanceof Text && walker.currentNode.data.trim() !== '') texts.push(walker.currentNode)
  }

  return texts
}

// The flex item that forces the row wider: the widest one that keeps min-width: auto, so it cannot shrink.
const widestItem = (row: Element) => {
  const items = composedChildren(row).map((item) => ({ item, width: widthOf(elementBox(item)), canShrink: getComputedStyle(item).minWidth !== 'auto' }))
  const stuck = items.filter((entry) => !entry.canShrink && entry.width > 0)

  return (stuck.length > 0 ? stuck : items).sort((a, b) => b.width - a.width)[0]?.item ?? null
}

const hasLongWord = (text: string) => text.split(/\s+/).some((word) => word.length >= LONG_WORD)

// For an inherited property the cause is the highest box inside the root that has the same value, where it is set.
export const originOf = (el: Element, root: Element, prop: string) => {
  const value = getComputedStyle(el).getPropertyValue(prop)
  let origin = el

  for (let parent = composedParent(el); parent !== null && root.contains(parent) && getComputedStyle(parent).getPropertyValue(prop) === value; parent = composedParent(parent)) origin = parent

  return origin
}

// Text that cannot wrap: white-space: nowrap somewhere above it, or a long word with no break allowed.
const textCause = (el: Element): CauseRef | null => {
  for (const node of descendantTexts(el)) {
    const parent = node.parentElement

    if (parent === null) continue

    const style = getComputedStyle(parent)

    if (style.whiteSpace === 'nowrap' || style.whiteSpace === 'pre') return { kind: 'nowrap-text', el: originOf(parent, el, 'white-space'), prop: 'white-space', is: style.whiteSpace }

    if (hasLongWord(node.data) && style.overflowWrap === 'normal' && style.wordBreak === 'normal') return { kind: 'unbreakable-text', el: parent, prop: 'overflow-wrap', is: 'normal' }
  }

  return null
}

const ownCause = (el: Element): CauseRef => {
  const style = getComputedStyle(el)

  if (style.position === 'absolute') return { kind: 'offscreen-position', el, prop: 'position', is: 'absolute' }

  if (el.matches('table, pre')) return { kind: 'wide-content', el, prop: 'width', is: style.width }

  if (el.matches('img, video, iframe, canvas, svg')) return { kind: 'fixed-width', el, prop: 'width', is: style.width }


  const text = textCause(el)

  if (text !== null) return text


  const isMinWidth = style.minWidth !== 'auto' && style.minWidth !== '0px'

  return { kind: 'fixed-width', el, prop: isMinWidth ? 'min-width' : 'width', is: isMinWidth ? style.minWidth : style.width }
}

const itemCause = (item: Element): CauseRef => {
  const style = getComputedStyle(item)

  if (style.minWidth === 'auto' && descendantTexts(item).length > 0) return { kind: 'flex-min-width', el: item, prop: 'min-width', is: 'auto' }

  if (style.flexShrink === '0') return { kind: 'fixed-width', el: item, prop: 'flex-shrink', is: '0' }


  return ownCause(item)
}

const flexCause = (row: Element, rowStyle: CSSStyleDeclaration, escaper: Element): CauseRef => {
  if (rowStyle.flexWrap === 'nowrap' && isControlRow(row)) return { kind: 'no-wrap-row', el: row, prop: 'flex-wrap', is: 'nowrap' }


  const item = widestItem(row) ?? escaper
  const text = textCause(item)

  // One line that cannot break (a nowrap nav) is the cause; min-width: 0 alone would only hide it.
  return text?.kind === 'nowrap-text' ? text : itemCause(item)
}

// Why an element leaves its parent: the parent's layout first (flex, grid), then the element itself.
export const escapeCause = (el: Element): CauseRef => {
  const parent = composedParent(el)

  if (parent === null || parent === document.body) return ownCause(el)


  const style = getComputedStyle(parent)

  if (isFlexRow(style)) return flexCause(parent, style, el)

  if (style.display.includes('grid')) return { kind: 'grid-track-min', el: parent, prop: 'grid-template-columns', is: style.gridTemplateColumns }


  return ownCause(el)
}

// Boxes that overlap with no text spilling: a grid track narrower than its content.
export const layoutCause = (container: Element): CauseRef | null => {
  const style = getComputedStyle(container)

  if (!style.display.includes('grid')) return null


  return { kind: 'grid-track-min', el: container, prop: 'grid-template-columns', is: style.gridTemplateColumns }
}

const saved = (el: HTMLElement, prop: string) => ({ value: el.style.getPropertyValue(prop), priority: el.style.getPropertyPriority(prop) })

// Set height: auto for a moment, measure, then put it back. Each test forces a layout, so its answer is kept.
// Boxes are released one at a time: releasing a box and its parent together lets the parent shrink with the box.
const releasedGrows = (el: HTMLElement) => {
  const before = elementBox(el)
  const height = saved(el, 'height')
  const maxHeight = saved(el, 'max-height')

  el.style.setProperty('height', 'auto', 'important')
  el.style.setProperty('max-height', 'none', 'important')

  const grown = elementBox(el).b - elementBox(el).t

  el.style.setProperty('height', height.value, height.priority)
  el.style.setProperty('max-height', maxHeight.value, maxHeight.priority)

  return grown > before.b - before.t + 1
}

// Forty rows of one component at one size grow alike: one of them is released for all.
const sizeKey = (el: Element) => `${signaturePath(el)}|${String(el.clientWidth)}x${String(el.clientHeight)}|${String(el.scrollHeight)}`

// Does the box grow when its height is released? A box that clips or scrolls says so without a write: its content
// is taller than its client area.
const isHeightLimited = (model: PageModel, el: Element) => {
  if (!(el instanceof HTMLElement)) return false

  if (styleOf(model, el).overflowY !== 'visible') return el.scrollHeight > el.clientHeight + 1


  return cached(model.heights, el, () => cached(model.heights, sizeKey(el), () => releasedGrows(el)))
}

// The nearest box, up to three levels, whose fixed height or max-height cuts its content.
export const heightCause = (model: PageModel, el: Element): CauseRef | null => {
  let current: Element | null = el

  for (let level = 0; level < 3 && current !== null && current !== document.body; level += 1) {
    if (isHeightLimited(model, current)) {
      const style = styleOf(model, current)
      const isMax = style.maxHeight !== 'none'

      return { kind: isMax ? 'max-height-clip' : 'fixed-height', el: current, prop: isMax ? 'max-height' : 'height', is: isMax ? style.maxHeight : style.height }
    }

    current = composedParent(current)
  }

  return null
}

// Text that spills out of its own box onto a neighbour.
export const spillCause = (model: PageModel, el: Element, axis: 'x' | 'y'): CauseRef => {
  if (axis === 'y') return heightCause(model, el) ?? { kind: 'overlap', el }


  return textCause(el) ?? escapeCause(el)
}
