// Walks the composed tree: open shadow roots and slotted content are visited in render order.

import { childrenIn } from './selector.ts'

const SKIPPED_TAGS = new Set(['script', 'style', 'template', 'noscript', 'head', 'meta', 'link', 'title'])

// Regions that never share an axis with their surroundings: tables, overlays and menus.
const ISOLATED = 'table, dialog, [popover], [role="dialog"], [role="menu"], [role="listbox"], [role="grid"], [data-radix-popper-content-wrapper]'

// Layout landmarks: the outermost one around an element is its region.
const LANDMARKS = 'aside, nav, header, footer, main, [role="navigation"], [role="banner"], [role="main"], [role="complementary"], [role="contentinfo"]'

export const OVERLAY_ID = 'inkline-overlay'

export const composedParent = (el: Element): Element | null => {
  if (el.assignedSlot !== null) return el.assignedSlot

  if (el.parentElement !== null) return el.parentElement


  const root = el.getRootNode()

  return root instanceof ShadowRoot ? root.host : null
}

export const composedChildren = (el: Element): Element[] => {
  if (el instanceof HTMLSlotElement) {
    const assigned = el.assignedElements({ flatten: true })

    return assigned.length > 0 ? assigned : childrenIn(el)
  }

  if (el.shadowRoot !== null) return childrenIn(el.shadowRoot)


  return childrenIn(el)
}

// Depth first, in document order. The visitor returns false to skip an element's subtree.
export const walkComposed = (root: Element, visit: (el: Element) => boolean) => {
  const stack: Element[] = [root]

  while (stack.length > 0) {
    const el = stack.pop()

    if (el === undefined || !visit(el)) continue


    const children = composedChildren(el)

    for (let index = children.length - 1; index >= 0; index -= 1) {
      const child = children[index]

      if (child !== undefined) stack.push(child)
    }
  }
}

export const isSkippedTag = (el: Element) => SKIPPED_TAGS.has(el.localName) || el.id === OVERLAY_ID

const isClippedOverflow = (value: string) => value === 'hidden' || value === 'clip'

const isVisuallyHidden = (el: Element, style: CSSStyleDeclaration) => {
  if (style.getPropertyValue('clip') === 'rect(0px, 0px, 0px, 0px)' || style.clipPath === 'inset(50%)') return true

  if (!isClippedOverflow(style.overflowX) || !isClippedOverflow(style.overflowY)) return false


  const rect = el.getBoundingClientRect()

  return rect.width <= 1 && rect.height <= 1
}

// Rendered and visible: hidden and screen-reader-only subtrees never produce samples.
export const isHidden = (el: Element, style: CSSStyleDeclaration) => {
  if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') return true

  if (Number(style.opacity) === 0) return true


  return isVisuallyHidden(el, style)
}

export const hasArea = (el: Element) => {
  const rect = el.getBoundingClientRect()

  return rect.width > 0 && rect.height > 0
}

export const ancestorsOf = (el: Element, stop: Element | null): Element[] => {
  const chain: Element[] = []
  let current: Element | null = el

  while (current !== null && current !== stop) {
    chain.push(current)
    current = composedParent(current)
  }

  return chain
}

// The element and at most count - 1 of its ancestors, nearest first: a short lineage never walks to the root.
export const nearestAncestors = (el: Element, count: number): Element[] => {
  const chain: Element[] = []
  let current: Element | null = el

  while (current !== null && chain.length < count) {
    chain.push(current)
    current = composedParent(current)
  }

  return chain
}

export const commonAncestor = (a: Element, b: Element): Element | null => {
  const seen = new Set(ancestorsOf(a, null))

  return ancestorsOf(b, null).find((el) => seen.has(el)) ?? null
}

// Regions are remembered per element for one measurement: items, samples and findings all ask again.
const regionMemo = { regions: new WeakMap<Element, Element | null>() }

export const resetRegions = () => {
  regionMemo.regions = new WeakMap()
}

// An element's region from its parent's: an isolated element starts its own; else it keeps the one above
// (the nearest isolated region, or the outermost landmark); a landmark with nothing above starts one.
const regionBelow = (el: Element, above: Element | null) => {
  if (el.matches(ISOLATED)) return el

  if (above !== null) return above


  return el.matches(LANDMARKS) ? el : null
}

// The nearest isolated region, else the outermost landmark, else the page.
export const regionOf = (el: Element): Element | null => {
  const pending: Element[] = []
  let current: Element | null = el

  while (current !== null && !regionMemo.regions.has(current)) {
    pending.push(current)
    current = composedParent(current)
  }

  let region = current === null ? null : (regionMemo.regions.get(current) ?? null)

  for (const node of pending.reverse()) {
    region = regionBelow(node, region)
    regionMemo.regions.set(node, region)
  }

  return region
}
