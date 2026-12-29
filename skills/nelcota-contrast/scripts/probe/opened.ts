// The state the audit was asked to open: where to click, and whether what should show is there.

import { elementOf, keysNow } from './collect.ts'
import { parentAcross } from './paint.ts'

const isDrawnNow = (el: Element) => {
  const rect = el.getBoundingClientRect()

  return rect.width > 0 && rect.height > 0 && el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
}

const shownIn = (selector: string) => [...document.querySelectorAll(selector)].filter(isDrawnNow)

// The middle of the first visible match, scrolled into view; null when nothing visible matches.
export const clickPoint = (selector: string) => {
  const [el] = shownIn(selector)

  if (el === undefined) return null


  globalThis.__aimed = el
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' })

  const rect = el.getBoundingClientRect()

  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
}

export const isShowing = (selector: string) => shownIn(selector).length > 0

// On screen, and not only drawn: a closed drawer waits just past the edge.
export const isOnScreenNow = (selector: string) =>
  shownIn(selector).some((el) => {
    const rect = el.getBoundingClientRect()

    return rect.right > 0 && rect.bottom > 0 && rect.left < innerWidth && rect.top < innerHeight
  })

const isInsideAny = (roots: Set<Element>, el: Element | null) => {
  for (let current = el; current !== null; current = parentAcross(current)) {
    if (roots.has(current)) return true
  }

  return false
}

export const keysIn = (selector: string) => {
  const roots = new Set(document.querySelectorAll(selector))

  return keysNow().filter((key) => isInsideAny(roots, elementOf(key)))
}
