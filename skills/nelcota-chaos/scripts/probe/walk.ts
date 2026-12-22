// Reads the page once per measurement: rendered elements in render order (open shadow roots and slotted content
// included), which of them are visible, and their visible text nodes. Every check works from this model.

import { textRects, unionOf } from './geometry.ts'
import { cached } from './memo.ts'
import { childrenIn } from './selector.ts'
import type { Box } from './types.ts'

export const OVERLAY_ID = 'nelcota-chaos-overlay'

const SKIPPED_TAGS = new Set(['script', 'style', 'template', 'noscript', 'head', 'meta', 'link', 'title'])

// Past this many elements the rest go unchecked, and the result says so.
const ELEMENT_LIMIT = 8000

// Caches live as long as one measurement: the page is still while the checks read it.
export type PageModel = {
  elements: Element[]
  visible: Set<Element>
  // The visible elements in render order, read by every check that looks for a kind of element.
  visibleList: Element[]
  styles: Map<Element, CSSStyleDeclaration>
  texts: Text[]
  capped: boolean
  rects: Map<Text, Box[]>
  selections: Map<string, Element[]>
  // Whether releasing a box's height lets it grow, by element and by component and size (see cause.ts).
  heights: Map<Element | string, boolean>
}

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

// Text that renders inside an element: its own text, its shadow root's, or what is slotted into it.
const textChildren = (el: Element): Text[] => {
  const nodes = el instanceof HTMLSlotElement ? el.assignedNodes({ flatten: true }) : [...(el.shadowRoot ?? el).childNodes]

  return nodes.filter((node): node is Text => node instanceof Text && node.data.trim() !== '')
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

export const commonAncestor = (a: Element, b: Element): Element | null => {
  const seen = new Set(ancestorsOf(a, null))

  return ancestorsOf(b, null).find((el) => seen.has(el)) ?? null
}

// Climbs without building the chain: called for every text node against every scope.
export const containsComposed = (outer: Element, inner: Node) => {
  for (let current = inner instanceof Element ? inner : inner.parentElement; current !== null; current = composedParent(current)) {
    if (current === outer) return true
  }

  return false
}

export const matchesSafe = (el: Element, selector: string) => {
  try {
    return el.matches(selector)
  } catch {
    return false
  }
}

export const closestSafe = (el: Element, selector: string) => {
  try {
    return el.closest(selector)
  } catch {
    return null
  }
}

const isValidSelector = (selector: string) => {
  try {
    document.createElement('div').matches(selector)

    return true
  } catch {
    return false
  }
}

export const ignoreSelector = (ignore: readonly string[]) => [`#${OVERLAY_ID}`, '[data-chaos-ignore]', ...ignore.filter(isValidSelector)].join(', ')

const isPainted = (style: CSSStyleDeclaration) => style.visibility === 'visible' && Number(style.opacity) > 0

type Visit = { el: Element; painted: boolean }

const shouldSkip = (el: Element, ignore: string) => SKIPPED_TAGS.has(el.localName) || matchesSafe(el, ignore)

const isRendered = (style: CSSStyleDeclaration) => style.display !== 'none' && style.contentVisibility !== 'hidden'

// Records one element and returns its children, last first, so the stack pops them in document order.
const visitElement = (model: PageModel, visit: Visit, selector: string): Visit[] => {
  if (shouldSkip(visit.el, selector)) return []


  const style = getComputedStyle(visit.el)

  if (!isRendered(style)) return []

  addElement(model, visit.el, style, visit.painted && isPainted(style))

  const painted = visit.painted && Number(style.opacity) > 0

  return composedChildren(visit.el)
    .map((el) => ({ el, painted }))
    .reverse()
}

// Depth first, parents before children. Opacity 0 hides a whole subtree; visibility can be turned back on below.
export const readPage = (ignore: readonly string[]): PageModel => {
  const model: PageModel = { elements: [], visible: new Set(), visibleList: [], styles: new Map(), texts: [], capped: false, rects: new Map(), selections: new Map(), heights: new Map() }
  const selector = ignoreSelector(ignore)
  // An SVG or XML document has no body: its root element holds what renders.
  const stack: Visit[] = [{ el: document.querySelector('body') ?? document.documentElement, painted: true }]

  for (let visit = stack.pop(); visit !== undefined; visit = stack.pop()) {
    if (model.elements.length >= ELEMENT_LIMIT) {
      model.capped = true

      break
    }

    stack.push(...visitElement(model, visit, selector))
  }

  return model
}

const addElement = (model: PageModel, el: Element, style: CSSStyleDeclaration, painted: boolean) => {
  model.elements.push(el)
  model.styles.set(el, style)

  if (!painted) return


  model.visible.add(el)
  model.visibleList.push(el)
  model.texts.push(...textChildren(el))
}

// The glyph rectangles of a text node, read once per measurement however many checks ask.
export const rectsOf = (model: PageModel, node: Text) => cached(model.rects, node, textRects)

export const boxOfText = (model: PageModel, node: Text) => unionOf(rectsOf(model, node))

export const visibleMatching = (model: PageModel, selector: string) => cached(model.selections, selector, () => model.visibleList.filter((el) => el.matches(selector)))

export const styleOf = (model: PageModel, el: Element) => model.styles.get(el) ?? getComputedStyle(el)

export const isPositioned = (style: CSSStyleDeclaration) => style.position === 'absolute' || style.position === 'fixed' || style.position === 'sticky'

const isClippedTiny = (el: Element, style: CSSStyleDeclaration) => {
  if (style.display === 'inline' || style.display === 'contents') return false

  if (style.overflowX === 'visible' && style.overflowY === 'visible') return false


  const rect = el.getBoundingClientRect()

  return rect.width <= 2 || rect.height <= 2
}

const isBoxHidden = (el: Element, style: CSSStyleDeclaration) =>
  isClippedTiny(el, style) || /inset\(50%|^inset\(.*100%/.test(style.clipPath) || style.getPropertyValue('clip').startsWith('rect(0')

// Screen-reader-only text (1px clipping boxes, clip or clip-path) is hidden on purpose, on the element or an ancestor.
export const isVisuallyHidden = (model: PageModel, el: Element) => {
  for (let current: Element | null = el; current !== null && current !== document.body && current !== document.documentElement; current = composedParent(current)) {
    if (isBoxHidden(current, styleOf(model, current))) return true
  }

  return false
}

export const textOf = (el: Element) => el.textContent.replace(/\s+/g, ' ').trim()
