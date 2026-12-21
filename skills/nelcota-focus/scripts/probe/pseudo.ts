// Pseudo-elements have no box in the DOM. A stretched link (an ::after with inset: 0 over a whole card) draws its
// focus ring there, so the area captured for the ring must reach it: its box is its containing block less its insets.

type Edges = { left: number; top: number; right: number; bottom: number }

const PSEUDOS = ['::before', '::after']
const PLACED = new Set(['absolute', 'fixed'])

const isPositioned = (el: Element) => getComputedStyle(el).position !== 'static'

// The padding box of the nearest positioned element, the element itself included: what an absolute pseudo sits in.
const containingEdges = (el: Element, position: string): Edges => {
  if (position === 'fixed') return { left: 0, top: 0, right: innerWidth, bottom: innerHeight }


  let block: Element | null = el

  while (block !== null && block !== document.documentElement && !isPositioned(block)) block = block.parentElement

  const target = block ?? document.documentElement
  const rect = target.getBoundingClientRect()
  const style = getComputedStyle(target)

  return {
    left: rect.left + Number.parseFloat(style.borderLeftWidth),
    top: rect.top + Number.parseFloat(style.borderTopWidth),
    right: rect.right - Number.parseFloat(style.borderRightWidth),
    bottom: rect.bottom - Number.parseFloat(style.borderBottomWidth),
  }
}

const insetOf = (value: string) => (value === 'auto' ? Number.NaN : Number.parseFloat(value))

// Only a pseudo pinned on all four sides has a box known from its insets; others keep the element's own box.
const pseudoEdges = (el: Element, pseudo: string): Edges | null => {
  const style = getComputedStyle(el, pseudo)
  const [left = Number.NaN, top = Number.NaN, right = Number.NaN, bottom = Number.NaN] = [style.left, style.top, style.right, style.bottom].map(insetOf)

  if (style.content === 'none' || !PLACED.has(style.position)) return null

  if ([left, top, right, bottom].some(Number.isNaN)) return null


  const block = containingEdges(el, style.position)

  return { left: block.left + left, top: block.top + top, right: block.right - right, bottom: block.bottom - bottom }
}

// The element's box grown to cover its stretched pseudo-elements.
export const drawnEdges = (el: Element): Edges => {
  const rect = el.getBoundingClientRect()
  const edges = PSEUDOS.flatMap((pseudo) => pseudoEdges(el, pseudo) ?? [])

  return {
    left: Math.min(rect.left, ...edges.map((edge) => edge.left)),
    top: Math.min(rect.top, ...edges.map((edge) => edge.top)),
    right: Math.max(rect.right, ...edges.map((edge) => edge.right)),
    bottom: Math.max(rect.bottom, ...edges.map((edge) => edge.bottom)),
  }
}
