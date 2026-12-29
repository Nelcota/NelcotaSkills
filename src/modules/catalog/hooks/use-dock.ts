import { type PointerEvent, useEffect, useRef } from 'react'

import { useReducedMotion } from '#shared/motion'

import { dockScale, dockShift } from '../dock.service'

/** From this width up the dock stands on its own, with room over it (`dock` in global.css). */
const WIDE_SCREEN = '(min-width: 80rem)'

/** The items have room to grow: at the foot of a narrow screen, or in a row that scrolls, they do not. */
const hasRoom = (bar: HTMLElement) => {
  const scroller = bar.parentElement

  if (scroller === null || bar.offsetWidth >= scroller.clientWidth) return false

  return window.matchMedia(WIDE_SCREEN).matches
}

const items = (bar: HTMLElement) => bar.querySelectorAll<HTMLElement>('li')

/** Writes the styles straight to the items: a render on every pointer move would fall behind. */
const grow = (bar: HTMLElement, pointerX: number) => {
  const pointer = pointerX - bar.getBoundingClientRect().left

  for (const item of items(bar)) {
    const distance = item.offsetLeft + item.offsetWidth / 2 - pointer

    item.style.translate = `${dockShift(distance)}px`
    item.querySelector('button')?.style.setProperty('scale', String(dockScale(distance)))
  }

  bar.style.setProperty('--dock-left', `${dockShift(-pointer)}px`)
  bar.style.setProperty('--dock-right', `${-dockShift(bar.offsetWidth - pointer)}px`)
}

const settle = (bar: HTMLElement) => {
  for (const item of items(bar)) {
    item.style.removeProperty('translate')
    item.querySelector('button')?.style.removeProperty('scale')
  }

  bar.style.removeProperty('--dock-left')
  bar.style.removeProperty('--dock-right')
}

/**
 * The dock swells under the mouse, and where it scrolls sideways it brings the shown skill into
 * sight. `shown` is the name of that skill.
 */
export const useDock = (shown: string) => {
  const barRef = useRef<HTMLUListElement>(null)
  const isReduced = useReducedMotion()

  useEffect(() => {
    const bar = barRef.current
    const item = bar?.querySelector<HTMLElement>(`[data-skill="${shown}"]`)

    if (bar === null || item === null || item === undefined) return

    // Only sideways: scrollIntoView would also pull the page to the dock.
    bar.parentElement?.scrollTo({
      left: item.offsetLeft + item.offsetWidth / 2 - bar.parentElement.clientWidth / 2,
    })
  }, [shown])

  return {
    barRef,
    onPointerMove: (event: PointerEvent<HTMLUListElement>) => {
      if (isReduced || event.pointerType !== 'mouse' || !hasRoom(event.currentTarget)) return

      grow(event.currentTarget, event.clientX)
    },
    onPointerLeave: (event: PointerEvent<HTMLUListElement>) => settle(event.currentTarget),
  }
}
