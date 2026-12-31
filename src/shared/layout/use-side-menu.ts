import { useState, useSyncExternalStore } from 'react'

/** Read too by the script in first-paint.tsx. */
export const MENU_KEY = 'nelcota-menu'

const listeners = new Set<() => void>()

const subscribe = (listener: () => void) => {
  listeners.add(listener)

  return () => listeners.delete(listener)
}

/** Storage throws in some private windows, and the menu works without it. */
const readIsOpen = () => {
  try {
    return localStorage.getItem(MENU_KEY) !== 'closed'
  } catch {
    return true
  }
}

const saveIsOpen = (isOpen: boolean) => {
  try {
    localStorage.setItem(MENU_KEY, isOpen ? 'open' : 'closed')
  } catch {
    return
  }

  for (const listener of listeners) listener()
}

/** Whether the menu beside the page is open. The browser remembers it. */
export const useSideMenu = () => {
  const isOpen = useSyncExternalStore(subscribe, readIsOpen, () => true)
  // Only a click moves it: a page that opens with the menu closed shows it closed at once.
  const [isMoving, setIsMoving] = useState(false)

  const toggle = () => {
    setIsMoving(true)
    saveIsOpen(!isOpen)
  }

  return { isOpen, isMoving, toggle }
}
