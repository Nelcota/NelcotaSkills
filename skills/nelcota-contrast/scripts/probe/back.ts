// What is behind a text, and where it is set: a color that fails only on one background is fixed there.

import { paintOf, parentAcross } from './paint.ts'
import { selectorOf } from './selector.ts'
import type { Back } from './types.ts'

const SEEN_FILL = 0.1

export const backOf = (el: Element): Back | null => {
  for (let current: Element | null = el; current !== null; current = parentAcross(current)) {
    if ((paintOf(getComputedStyle(current).backgroundColor)?.a ?? 0) < SEEN_FILL) continue

    const inline = current instanceof HTMLElement && current.style.backgroundColor !== ''

    return { sel: selectorOf(current), inline }
  }

  return null
}
