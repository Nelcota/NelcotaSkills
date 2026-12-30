import { useEffect, useRef } from 'react'

import { isCalm } from '#shared/ui'

const SPEED = 0.055
const MAX_FRAME_MS = 50

/** A row that passes slowly and hurries with the scroll. `copies` is how many times it repeats. */
export const useMarquee = (copies: number) => {
  const track = useRef<HTMLUListElement>(null)

  useEffect(() => {
    const element = track.current

    if (element === null || isCalm()) return

    let frame = 0
    let before = performance.now()
    let scroll = window.scrollY
    let push = 0
    let shift = 0

    const step = (now: number) => {
      const time = Math.min(MAX_FRAME_MS, now - before)

      push += ((window.scrollY - scroll) * 0.35 - push) * 0.12
      before = now
      scroll = window.scrollY
      shift = (shift + time * SPEED + Math.abs(push)) % (element.scrollWidth / copies)
      element.style.translate = `${-shift}px`
      frame = requestAnimationFrame(step)
    }

    const observer = new IntersectionObserver((entries) => {
      cancelAnimationFrame(frame)

      if (entries.at(-1)?.isIntersecting === true) frame = requestAnimationFrame(step)
    })

    observer.observe(element)

    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [copies])

  return track
}
