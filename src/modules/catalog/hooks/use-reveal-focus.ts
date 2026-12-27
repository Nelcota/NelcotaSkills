import { useEffect, useRef } from 'react'

/**
 * The button that reveals the rest of a list goes away once used. This moves the focus to the first
 * item it revealed, so the keyboard carries on from there instead of from the top of the page.
 */
export const useRevealFocus = (isExpanded: boolean, firstRevealed: number) => {
  const listRef = useRef<HTMLUListElement>(null)
  const wasAsked = useRef(false)

  useEffect(() => {
    if (!isExpanded || !wasAsked.current) return

    wasAsked.current = false
    listRef.current?.children[firstRevealed]
      ?.querySelector('button')
      ?.focus({ preventScroll: true })
  }, [isExpanded, firstRevealed])

  const askFocus = () => {
    wasAsked.current = true
  }

  return { listRef, askFocus }
}
