// Whose ink is it. The bare capture hides every glyph on the page, so where two elements share an area (a cookie
// bar over a paragraph) the difference holds the letters of both. This file says which elements share their area,
// and hides the glyphs of chosen elements alone, so each one is judged by its own letters.

import { isSvgText, opacityUp, paintOf, parentAcross } from './paint.ts'
import { childrenIn } from './selector.ts'
import type { Box, Cover } from './types.ts'

type Ink = { owner: Element; box: Box }

const NO_INK = 'script, style, noscript, template, option, title, desc, metadata, textarea, select'
const INK_FIELDS = 'input, textarea, select, [data-nelcota-icon]'
const SAME_CONTROL = 'a[href], button, [role="button"], [role="link"], summary'
const SOLO_ID = 'nelcota-contrast-solo'
const SOLO_ATTR = 'data-nelcota-solo'
const SOLO_CSS = `[${SOLO_ATTR}]::placeholder { color: transparent !important; -webkit-text-fill-color: transparent !important; }`
// Boxes that touch by a pixel, as two words of one line do, share no glyphs.
const TOUCH = 1

const inkBox = (rect: DOMRect): Box => ({ x: rect.x, y: rect.y, w: rect.width, h: rect.height })

const isNearView = (box: Box) => box.w > 0 && box.h > 0 && box.x < innerWidth && box.y < innerHeight && box.x + box.w > 0 && box.y + box.h > 0

export const overlaps = (first: Box, second: Box) =>
  Math.min(first.x + first.w, second.x + second.w) - Math.max(first.x, second.x) > TOUCH && Math.min(first.y + first.h, second.y + second.h) - Math.max(first.y, second.y) > TOUCH

const isPainted = (el: Element) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true })

const textInks = (node: Node): Ink[] => {
  const owner = node.parentElement

  if (owner === null || (node.textContent ?? '').trim() === '' || owner.closest(NO_INK) !== null) return []


  const range = document.createRange()

  range.selectNodeContents(node)

  const boxes = [...range.getClientRects()].map(inkBox).filter(isNearView)

  return boxes.length > 0 && isPainted(owner) ? boxes.map((box) => ({ owner, box })) : []
}

const inksUnder = (root: ParentNode): Ink[] => {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const inks: Ink[] = []

  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) inks.push(...textInks(node))

  for (const owner of root.querySelectorAll(INK_FIELDS)) {
    const box = inkBox(owner.getBoundingClientRect())

    if (isNearView(box) && isPainted(owner)) inks.push({ owner, box })
  }

  return inks
}

// Every glyph and icon the bare capture hides on this screen, disabled controls and text cut by the edge included.
export const inksOnScreen = (roots: ParentNode[]) => roots.flatMap(inksUnder)

export const isShared = (el: Element, boxes: Box[], inks: Ink[]) => boxes.some((box) => inks.some((ink) => ink.owner !== el && overlaps(ink.box, box)))

const restoreStyle = (el: Element, style: string | null) => {
  if (style === null) {
    el.removeAttribute('style')

    return
  }

  el.setAttribute('style', style)
}

const isWithin = (outer: Element, inner: Element) => {
  for (let current: Element | null = inner; current !== null; current = parentAcross(current)) {
    if (current === outer) return true
  }

  return false
}

type Point = [number, number]

// What is under the point, topmost first, through open shadow roots.
const layersAt = (root: Document | ShadowRoot, [x, y]: Point): Element[] =>
  root
    .elementsFromPoint(x, y)
    .filter((el) => el.getRootNode() === root)
    .flatMap((el) => (el.shadowRoot === null ? [el] : [...layersAt(el.shadowRoot, [x, y]), el]))

const PAINTED = 'img, video, canvas, iframe, svg, svg *'
// A tint under this mutes nothing a reader would notice.
const MIN_TINT = 0.1

const hasFill = (el: Element, pseudo: string | null) => {
  const style = getComputedStyle(el, pseudo)

  if (pseudo !== null && style.content === 'none') return false


  return style.backgroundImage !== 'none' || style.backdropFilter !== 'none' || (paintOf(style.backgroundColor)?.a ?? 0) * opacityUp(el) >= MIN_TINT
}

const holds = (el: Element, [x, y]: Point) => [...el.getClientRects()].some((rect) => x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom)

// Whether this layer draws anything at the point. Outside its own box it is hit through a pseudo-element (a link
// stretched over its card is transparent) or, for an open modal, through its backdrop.
const paintsAt = (layer: Element, point: Point) => {
  if (holds(layer, point) && (layer.matches(PAINTED) || hasFill(layer, null))) return true


  return layer.matches(':modal') || hasFill(layer, '::before') || hasFill(layer, '::after')
}

// An icon under its button's own touch target, or a field under its own label, is not covered.
const isOwn = (el: Element, hit: Element) => {
  const control = el.closest(SAME_CONTROL)

  if (control !== null && isWithin(control, hit)) return true


  const label = hit.closest('label')

  return label?.control === el
}

const isRelated = (el: Element, layer: Element) => isWithin(el, layer) || isWithin(layer, el) || isOwn(el, layer)

// Something unrelated is painted over the element there. Layers under it come after it, and do not count.
const isCoveredAt = (el: Element, point: Point) => {
  for (const layer of layersAt(document, point)) {
    if (isRelated(el, layer)) return false

    if (paintsAt(layer, point)) return true
  }

  return false
}

const textPoints = (box: Box): Point[] => {
  const [left, right] = [box.x + box.w / 8, box.x + (box.w * 7) / 8]
  const [top, bottom] = [box.y + box.h / 4, box.y + (box.h * 3) / 4]

  return [[box.x + box.w / 2, box.y + box.h / 2], [left, top], [right, top], [left, bottom], [right, bottom]]
}

// Just inside the middle of each side: where a field shows its edge.
const edgePoints = (box: Box): Point[] => [
  [box.x + box.w / 2, box.y + 1],
  [box.x + box.w / 2, box.y + box.h - 1],
  [box.x + 1, box.y + box.h / 2],
  [box.x + box.w - 1, box.y + box.h / 2],
]

// An element the mouse goes through is not in the list of layers: it is put there while it is looked for.
const withHits = <T>(el: Element, look: () => T): T => {
  if (!(el instanceof HTMLElement || el instanceof SVGElement) || getComputedStyle(el).pointerEvents !== 'none') return look()


  const style = el.getAttribute('style')

  el.style.setProperty('pointer-events', 'auto', 'important')

  const found = look()

  restoreStyle(el, style)

  return found
}

const coverAt = (el: Element, points: Point[]): Cover => {
  const covered = withHits(el, () => points.filter((point) => isCoveredAt(el, point)).length)

  if (covered === 0) return 'none'


  return covered === points.length ? 'all' : 'some'
}

export const edgeCover = (el: Element, boxes: Box[]) => coverAt(el, boxes.flatMap(edgePoints))

// A paragraph half under a bar is read by its clear lines; with none clear, by all of them.
export const clearBoxes = (el: Element, boxes: Box[]): { boxes: Box[]; cover: Cover } => {
  const clear = boxes.filter((box) => coverAt(el, textPoints(box)) === 'none')

  return clear.length > 0 ? { boxes: clear, cover: 'none' } : { boxes, cover: coverAt(el, boxes.flatMap(textPoints)) }
}

const before: { styles: Array<{ el: Element; style: string | null }> } = { styles: [] }

const paintOver = (el: Element, styles: Record<string, string>) => {
  if (!(el instanceof HTMLElement || el instanceof SVGElement)) return


  before.styles.push({ el, style: el.getAttribute('style') })

  for (const [name, value] of Object.entries(styles)) el.style.setProperty(name, value, 'important')
}

const hideOwn = (el: Element) => {
  el.setAttribute(SOLO_ATTR, '')

  if (el.hasAttribute('data-nelcota-icon')) {
    paintOver(el, { opacity: '0' })

    return
  }

  if (isSvgText(el)) {
    paintOver(el, { fill: 'transparent', stroke: 'transparent' })

    return
  }

  const clipped = getComputedStyle(el).backgroundClip === 'text'

  paintOver(el, { '-webkit-text-fill-color': 'transparent', ...(clipped ? { 'background-image': 'none' } : {}) })
}

const ownPaint = (el: Element): Record<string, string> => {
  const { fill, stroke, webkitTextFillColor } = getComputedStyle(el)

  return isSvgText(el) ? { fill, stroke } : { '-webkit-text-fill-color': webkitTextFillColor }
}

// Hides the glyphs of these elements only. The fill color is inherited, so the children keep theirs by hand.
export const solo = (els: Element[]) => {
  const style = document.createElement('style')

  style.id = SOLO_ID
  style.textContent = SOLO_CSS
  document.head.append(style)

  const kept = els.flatMap((el) => childrenIn(el)).map((el) => ({ el, styles: ownPaint(el) }))

  for (const { el, styles } of kept) paintOver(el, styles)

  for (const el of els) hideOwn(el)
}


// Last written, first restored: a child can also be one of the hidden elements.
export const unsolo = () => {
  document.getElementById(SOLO_ID)?.remove()

  for (const { el, style } of before.styles.toReversed()) {
    restoreStyle(el, style)
    el.removeAttribute(SOLO_ATTR)
  }

  before.styles = []
}
