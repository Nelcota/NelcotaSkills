import { useEffect, useState } from 'react'

import { useReducedMotion } from '#shared/motion'

import { nextFrame } from '../catalog.service'

const STEP_MS = 900

/**
 * Plays the audits one after the other: each row is found open, then closed. The page is built with
 * the first audit already closed, which is also where it stays for who asked for less motion.
 */
export const useAuditScenes = (rowCounts: readonly number[], isPlaying: boolean) => {
  const isReduced = useReducedMotion()
  const [frame, setFrame] = useState({ scene: 0, fixed: rowCounts[0] ?? 0 })

  const isRunning = isPlaying && !isReduced && rowCounts.length > 0

  useEffect(() => {
    if (!isRunning) return undefined

    const timer = setInterval(() => setFrame((last) => nextFrame(last, rowCounts)), STEP_MS)

    return () => clearInterval(timer)
  }, [isRunning, rowCounts])

  return frame
}
