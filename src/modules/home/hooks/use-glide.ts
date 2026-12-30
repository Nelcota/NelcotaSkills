import { useEffect, useRef } from 'react'

import { isCalm } from '#shared/ui'

const WAIT_MS = 250
const GLIDE_MS = 900
/** The side after goes a little past the middle, so what changed is on the screen. */
const TARGET = 56

/** Each new skill shows its correction by itself. From there on the handle is the person's. */
export const useGlide = (key: string, onMove: (position: number) => void) => {
  const frame = useRef(0)
  const move = useRef(onMove)
  const isFirst = useRef(true)

  useEffect(() => {
    move.current = onMove
  })

  useEffect(() => {
    if (isFirst.current) {
      isFirst.current = false

      return
    }

    if (isCalm()) {
      move.current(TARGET)

      return
    }

    const start = performance.now()

    const step = (now: number) => {
      const part = Math.min(1, Math.max(0, (now - start - WAIT_MS) / GLIDE_MS))

      move.current(TARGET * (1 - (1 - part) ** 4))

      if (part < 1) frame.current = requestAnimationFrame(step)
    }

    frame.current = requestAnimationFrame(step)

    return () => cancelAnimationFrame(frame.current)
  }, [key])

  return () => cancelAnimationFrame(frame.current)
}
