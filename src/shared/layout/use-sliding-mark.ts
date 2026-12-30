import { useLocation } from '@tanstack/react-router'
import { type RefObject, useEffect } from 'react'

import { isCalm } from '#shared/ui'

const SLIDE = { duration: 280, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }

/** Where the mark was. Kept outside React, since each page mounts a menu of its own. */
const last: { top: number | null } = { top: null }

/** Slides the mark of the menu from the page that was open to the one that opened. */
export const useSlidingMark = (menu: RefObject<HTMLElement | null>) => {
  const href = useLocation({ select: (location) => location.href })

  useEffect(() => {
    const row = menu.current?.querySelector<HTMLElement>('[aria-current="page"]')

    if (menu.current === null || row === null || row === undefined) return

    const from = last.top
    const top = row.getBoundingClientRect().top - menu.current.getBoundingClientRect().top

    last.top = top

    if (from === null || from === top) return

    if (isCalm()) return

    menu.current.animate(
      { top: [`${String(from)}px`, `${String(top)}px`] },
      { ...SLIDE, pseudoElement: '::before' },
    )
  }, [href, menu])
}
