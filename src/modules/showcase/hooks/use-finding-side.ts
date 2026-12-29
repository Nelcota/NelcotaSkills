import { useEffect, useState } from 'react'
import { useInView } from 'react-intersection-observer'

import { useReducedMotion } from '#shared/motion'

import type { ViewerSide } from '../showcase.types'

/** Long enough to see what is wrong before it is put right. */
const MISS_MS = 1800

/**
 * Which side of a finding shows. The miss comes first and is put right once, a moment after it
 * scrolls into view; from then on, or as soon as the visitor picks a side, it stays put. With
 * reduced motion, or before the page is interactive, it is right from the start.
 */
export const useFindingSide = () => {
  const { ref, inView: isInView } = useInView({ threshold: 0.6, triggerOnce: true })
  const isReduced = useReducedMotion()
  const [picked, setPicked] = useState<ViewerSide | null>(null)

  const shouldPlay = isInView && !isReduced && picked === null

  useEffect(() => {
    if (!shouldPlay) return undefined

    const timer = setTimeout(() => setPicked('after'), MISS_MS)

    return () => clearTimeout(timer)
  }, [shouldPlay])

  return { ref, side: picked ?? (isReduced ? 'after' : 'before'), pick: setPicked }
}
