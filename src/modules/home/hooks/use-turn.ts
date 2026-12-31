import { type RefObject, useEffect, useState } from 'react'

import { isCalm } from '#shared/ui'

/** Goes around a number of things, one at a time, while the element is on the screen. */
export const useTurn = (ref: RefObject<HTMLElement | null>, count: number, every: number) => {
  const [turn, setTurn] = useState({ now: 0, before: null as number | null })

  useEffect(() => {
    const element = ref.current

    if (element === null || isCalm()) return

    let isSeen = true
    const observer = new IntersectionObserver((entries) => {
      isSeen = entries.at(-1)?.isIntersecting ?? false
    })
    const timer = setInterval(() => {
      if (document.hidden || !isSeen) return

      setTurn(({ now }) => ({ now: (now + 1) % count, before: now }))
    }, every)

    observer.observe(element)

    return () => {
      observer.disconnect()
      clearInterval(timer)
    }
  }, [ref, count, every])

  return turn
}
