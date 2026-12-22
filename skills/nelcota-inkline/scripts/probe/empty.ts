// Elements with nothing in them that still take room: a flex or grid gap, or the space after them in a line.

import { describe } from './selector.ts'
import { composedChildren, composedParent, hasArea, isSkippedTag } from './walk.ts'

const LEVELS = 3
const OUT_OF_FLOW = new Set(['absolute', 'fixed'])

const isEmptyInFlow = (el: Element) => {
  if (isSkippedTag(el) || el.localName === 'br' || el.localName === 'wbr' || hasArea(el)) return false


  const style = getComputedStyle(el)

  return style.display !== 'none' && style.display !== 'contents' && !OUT_OF_FLOW.has(style.position)
}

export const emptyChildOf = (el: Element) => composedChildren(el).find(isEmptyInFlow) ?? null

// Said when no style explains a deviation: the first empty element inside the deviant or beside it, a few levels up.
export const emptyHint = (el: Element): string | null => {
  let current: Element | null = el

  for (let level = 0; level < LEVELS && current !== null && current !== document.body; level += 1) {
    const empty = emptyChildOf(current)

    if (empty !== null) return `${describe(empty)} is empty but still takes a gap or a space beside it: leave it out while it is empty (display: none)`


    current = composedParent(current)
  }

  return null
}
