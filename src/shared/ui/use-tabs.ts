import { useRef, useState, type KeyboardEvent } from 'react'

import { nextTabIndex } from './next-tab-index'

/** Selection and keyboard moves for a row of tabs: arrows, Home and End, focus follows. */
export const useTabs = (count: number, initial = 0) => {
  const [selected, setSelected] = useState(initial)
  const tabs = useRef<(HTMLButtonElement | null)[]>([])

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const next = nextTabIndex(selected, event.key, count)

    if (next === null) return

    event.preventDefault()
    setSelected(next)
    tabs.current[next]?.focus()
  }

  const register = (index: number) => (element: HTMLButtonElement | null) => {
    tabs.current[index] = element
  }

  return { selected, setSelected, onKeyDown, register }
}
