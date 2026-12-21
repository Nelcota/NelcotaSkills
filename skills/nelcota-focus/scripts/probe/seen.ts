// Where the focused element is, and whether the user can see it: drawn, on screen, not under a fixed bar.

import { boxOf } from './geometry.ts'
import { drawnEdges } from './pseudo.ts'
import { keyOf } from './registry.ts'
import { selectorOf } from './selector.ts'
import type { Box, Snap, Visibility } from './types.ts'

// The focus ring sits outside the box, often with an offset: the captured area leaves room for it.
const RING_ROOM = 8

// The focused element, through open shadow roots; null when focus is on the page itself.
const innerActive = (el: Element | null) => el?.shadowRoot?.activeElement ?? null

export const deepActive = (): Element | null => {
  let active = document.activeElement

  for (let inner = innerActive(active); inner !== null; inner = innerActive(inner)) active = inner

  if (active === null || active === document.body || active === document.documentElement) return null


  return active
}

const isTiny = (rect: DOMRect) => rect.width * rect.height <= 4

const isOffscreen = (rect: DOMRect) => rect.right <= 0 || rect.bottom <= 0 || rect.left >= innerWidth || rect.top >= innerHeight

const isDrawn = (el: Element) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true })

const deepHit = (x: number, y: number) => {
  let hit = document.elementFromPoint(x, y)

  for (let inner = hit?.shadowRoot?.elementFromPoint(x, y) ?? null; inner !== null && inner !== hit; inner = inner.shadowRoot?.elementFromPoint(x, y) ?? null) hit = inner

  return hit
}

// The center and the middle of each edge: corners are left out, since a rounded corner shows what lies behind it.
const samplePoints = (rect: DOMRect): Array<[number, number]> => {
  const inset = Math.min(3, rect.width / 4, rect.height / 4)
  const left = Math.max(rect.left + inset, 0)
  const right = Math.min(rect.right - inset, innerWidth - 1)
  const top = Math.max(rect.top + inset, 0)
  const bottom = Math.min(rect.bottom - inset, innerHeight - 1)
  const middleX = (left + right) / 2
  const middleY = (top + bottom) / 2

  return [[middleX, middleY], [middleX, top], [middleX, bottom], [left, middleY], [right, middleY]]
}

// Something else is drawn there: not the element, not inside it, not one of its ancestors.
const isCover = (el: Element, hit: Element | null): hit is Element => hit !== null && hit !== el && !el.contains(hit) && !hit.contains(el)

const PINNED = new Set(['fixed', 'sticky'])

// The fixed or sticky bar the hit belongs to, which is what to make room for; else the hit itself.
const describeCover = (hit: Element) => {
  for (let current: Element | null = hit; current !== null; current = current.parentElement) {
    const position = getComputedStyle(current).position

    if (PINNED.has(position)) return `${selectorOf(current)} (position: ${position}, ${String(Math.round(current.getBoundingClientRect().height))}px tall)`
  }

  return selectorOf(hit)
}

const isGone = (el: Element) => {
  const rect = el.getBoundingClientRect()

  return !isDrawn(el) || isTiny(rect) || isOffscreen(rect)
}

// The outermost hidden ancestor (a closed drawer, a collapsed panel) is what to take out of the tab order.
const hiddenRoot = (el: Element) => {
  let root = el

  while (root.parentElement !== null && root.parentElement !== document.body && isGone(root.parentElement)) root = root.parentElement

  return root
}

const hidingDeclaration = (style: CSSStyleDeclaration) => {
  if (style.transform !== 'none') return `transform: ${style.transform}`

  if (style.visibility === 'hidden') return 'visibility: hidden'

  if (style.opacity === '0') return 'opacity: 0'


  return 'outside the viewport'
}

const describeHidden = (el: Element) => {
  const root = hiddenRoot(el)

  return `${selectorOf(root)} (${hidingDeclaration(getComputedStyle(root))})`
}

const CLIPPING = new Set(['hidden', 'clip'])

// A collapsed panel (max-height: 0 and overflow: hidden) keeps its links in the tab order with nothing left to show.
const clippedBy = (el: Element) => {
  for (let current = el.parentElement; current !== null && current !== document.body; current = current.parentElement) {
    const style = getComputedStyle(current)
    const clips = CLIPPING.has(style.overflowX) || CLIPPING.has(style.overflowY)

    if (clips && isTiny(current.getBoundingClientRect())) return `${selectorOf(current)} (overflow: ${style.overflowY}, ${String(Math.round(current.getBoundingClientRect().height))}px tall)`
  }

  return null
}

const visibilityOf = (el: Element): { vis: Visibility; cover: string | null } => {
  const rect = el.getBoundingClientRect()

  if (!isDrawn(el) || isTiny(rect)) return { vis: 'hidden', cover: describeHidden(el) }

  const clipper = clippedBy(el)

  if (clipper !== null) return { vis: 'hidden', cover: clipper }

  if (isOffscreen(rect)) return { vis: 'offscreen', cover: describeHidden(el) }


  const covers = samplePoints(rect).map(([x, y]) => deepHit(x, y)).filter((hit) => isCover(el, hit))
  const first = covers[0]

  if (first === undefined) return { vis: 'shown', cover: null }


  return { vis: covers.length === 5 ? 'covered' : 'partly', cover: describeCover(first) }
}

// A hidden input (a custom checkbox, a file input under a button) shows its focus on its label or parent.
const indicatorOf = (el: Element, vis: Visibility) => {
  if (vis !== 'hidden') return el

  const label = el instanceof HTMLInputElement ? el.labels?.[0] : undefined


  return label ?? el.parentElement ?? el
}

const clipOf = (el: Element): Box | null => {
  const rect = drawnEdges(el)
  const left = Math.max(rect.left - RING_ROOM, 0)
  const top = Math.max(rect.top - RING_ROOM, 0)
  const right = Math.min(rect.right + RING_ROOM, innerWidth)
  const bottom = Math.min(rect.bottom + RING_ROOM, innerHeight)

  if (right - left < 1 || bottom - top < 1) return null


  return boxOf({ left, top, width: right - left, height: bottom - top }, scrollX, scrollY)
}

const isInFixed = (el: Element) => {
  for (let current: Element | null = el; current !== null; current = current.parentElement) {
    if (getComputedStyle(current).position === 'fixed') return true
  }

  return false
}

// Tab into a field selects its text, and the selection would pass for a ring: collapse it before the capture.
const collapseSelection = (el: Element) => {
  if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return

  // Inputs without a text selection (checkbox, range, color) report null and have none to collapse.
  const end = el.selectionEnd

  if (end === null) return

  el.setSelectionRange(end, end)
}

// The page counts as scrolled sideways when the element reaches past the right edge or focus moved the page left.
const SIDE_SLACK = 1

const reachesPast = (el: Element, width: number) => el.getBoundingClientRect().right + scrollX > width + SIDE_SLACK

// The outermost ancestor wider than the viewport: the container that needs min-width: 0, wrapping or its own scroll.
const sidewaysOf = (el: Element) => {
  const width = document.documentElement.clientWidth

  if (document.documentElement.scrollWidth <= width + SIDE_SLACK) return null

  if (scrollX === 0 && !reachesPast(el, width)) return null


  let widest: Element | null = null

  for (let current: Element | null = el; current !== null && current !== document.body; current = current.parentElement) {
    if (reachesPast(current, width)) widest = current
  }

  if (widest === null) return null


  return `${selectorOf(widest)} reaches ${String(Math.round(widest.getBoundingClientRect().right + scrollX))}px in a ${String(width)}px viewport`
}

// The area a container shows: inside its borders, without its scrollbar.
const paddingBoxOf = (el: Element) => {
  const rect = el.getBoundingClientRect()
  const left = rect.left + el.clientLeft
  const top = rect.top + el.clientTop

  return { left, top, right: left + el.clientWidth, bottom: top + el.clientHeight }
}

const cuts = (shown: { left: number; top: number; right: number; bottom: number }, rect: DOMRect, reach: number) =>
  rect.left - reach < shown.left - SIDE_SLACK || rect.top - reach < shown.top - SIDE_SLACK || rect.right + reach > shown.right + SIDE_SLACK || rect.bottom + reach > shown.bottom + SIDE_SLACK

// Chromium serializes lengths after the color. Only solid, centered outer shadows form a uniform ring.
const shadowReach = (style: CSSStyleDeclaration) => {
  const shadows = style.boxShadow.replaceAll(/[^\s,]+\([^)]*\)/g, '').split(',')
  const spreads = shadows.map((shadow) => /^\s*0px 0px 0px ([\d.]+)px\s*$/.exec(shadow)?.[1] ?? '0')

  return Math.max(...spreads.map(Number))
}

const outlineReach = (style: CSSStyleDeclaration) => style.outlineStyle === 'none' ? 0 : Number.parseFloat(style.outlineWidth) + Number.parseFloat(style.outlineOffset)

const ringClipOf = (el: Element) => {
  const style = getComputedStyle(el)
  const outline = outlineReach(style)
  const shadow = shadowReach(style)
  const reach = Math.max(outline, shadow)

  if (!(reach > 0)) return null


  const rect = el.getBoundingClientRect()

  for (let current = el.parentElement; current !== null && current !== document.body; current = current.parentElement) {
    const own = getComputedStyle(current)

    if (own.overflowX !== 'visible' && cuts(paddingBoxOf(current), rect, reach)) return `${selectorOf(current)} (overflow: ${own.overflowX === own.overflowY ? own.overflowX : `${own.overflowX} ${own.overflowY}`}) cuts the ${shadow > outline ? 'box-shadow' : 'outline'}`
  }

  return null
}

export const snap = (): Snap | null => {
  const el = deepActive()

  if (el === null) return null


  const { vis, cover } = visibilityOf(el)
  const rect = el.getBoundingClientRect()

  collapseSelection(el)

  return {
    key: keyOf(el),
    sel: selectorOf(el),
    tag: el.localName,
    tabindex: Number(el.getAttribute('tabindex') ?? 0),
    box: boxOf(rect, scrollX, scrollY),
    // A fixed element stays where it is on screen whatever the scroll: the drawing places it in screen coordinates.
    mark: isInFixed(el) ? boxOf(rect, 0, 0) : boxOf(rect, scrollX, scrollY),
    clip: vis === 'offscreen' ? null : clipOf(indicatorOf(el, vis)),
    vis,
    cover,
    side: sidewaysOf(el),
    ringClip: vis === 'shown' || vis === 'partly' ? ringClipOf(el) : null,
  }
}

// The element taken out of focus and back, so the CLI can capture the same area with and without the ring.
const blurred: { el: Element | null } = { el: null }

export const blurActive = () => {
  const el = deepActive()

  blurred.el = el

  if (el instanceof HTMLElement || el instanceof SVGElement) el.blur()
}

export const refocus = () => {
  const el = blurred.el

  blurred.el = null

  if (el instanceof HTMLElement || el instanceof SVGElement) el.focus({ preventScroll: true })
}
