// What a box shows of itself: a fill, a border or a shadow the eye can tell from what is behind it.

import { ancestorsOf, composedChildren, composedParent } from './walk.ts'

// A color with no alpha draws nothing: utility classes leave such borders and shadows on boxes nobody sees.
const isClear = (color: string) => color === 'transparent' || /^rgba\(.*,\s*0\)$|\/\s*0\)$/.test(color)

const COLORS = /[a-z]+\([^()]*\)/g

const castsShadow = (style: CSSStyleDeclaration) => (style.boxShadow.match(COLORS) ?? []).some((color) => !isClear(color))

const hasBorder = (style: CSSStyleDeclaration) => Number.parseFloat(style.borderTopWidth) > 0 && !isClear(style.borderTopColor)

// One set to a size of its own is a detail, such as the underline that grows under the pointer.
const hasGradient = (style: CSSStyleDeclaration) => style.backgroundImage.includes('gradient(') && style.backgroundSize === 'auto'

const CANVAS = 'rgb(255, 255, 255)'

// The color behind an element: the nearest fill above it, or the white of an empty page. Null when it cannot be told,
// over a gradient or on the canvas of a dark color scheme.
const backdropOf = (el: Element): string | null => {
  const parent = composedParent(el)

  for (const ancestor of parent === null ? [] : ancestorsOf(parent, null)) {
    const style = getComputedStyle(ancestor)

    if (hasGradient(style)) return null

    if (!isClear(style.backgroundColor)) return style.backgroundColor
  }

  return getComputedStyle(document.documentElement).colorScheme.includes('dark') ? null : CANVAS
}

// A fill of the same color as what is behind it is not seen, unless a border or a shadow draws its edge.
const showsEdge = (style: CSSStyleDeclaration, el: Element) => {
  if (Number(style.opacity) === 0) return false

  if (hasBorder(style) || castsShadow(style) || hasGradient(style)) return true


  return !isClear(style.backgroundColor) && style.backgroundColor !== backdropOf(el)
}

const isSameSize = (width: number, height: number, rect: DOMRect) => Math.abs(width - rect.width) <= 2 && Math.abs(height - rect.height) <= 2

// The fill of a chosen tab is often a layer of its own: an empty child, or a pseudo-element, as large as the tab.
const hasLayer = (el: Element) => {
  const rect = el.getBoundingClientRect()

  const isLayer = (child: Element) => {
    const layer = child.getBoundingClientRect()

    return isSameSize(layer.width, layer.height, rect) && showsEdge(getComputedStyle(child), el)
  }

  if (composedChildren(el).some(isLayer)) return true


  return ['::before', '::after'].some((pseudo) => {
    const style = getComputedStyle(el, pseudo)

    return style.content !== 'none' && isSameSize(Number.parseFloat(style.width), Number.parseFloat(style.height), rect) && showsEdge(style, el)
  })
}

// Whether each element shows a box, remembered for one measurement: the items of a card all ask about the card.
export const paintReader = () => {
  const known = new Map<Element, boolean>()

  return (el: Element) => {
    const answer = known.get(el) ?? (showsEdge(getComputedStyle(el), el) || hasLayer(el))

    known.set(el, answer)

    return answer
  }
}
