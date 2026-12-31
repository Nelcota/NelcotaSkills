import { useEffect, useRef, useState, useSyncExternalStore } from 'react'

import { isCalm } from '#shared/ui'

/** How long each of the three steps of a skill takes. The last one puts the mistake right. */
const STEP_MS = [1100, 900, 900] as const

/** The step in which the mistake is put right. */
const FIX_STEP = STEP_MS.length - 1

const DONE = STEP_MS.length

/** How much of the scene has to be on the screen before it plays. */
const IN_VIEW = 0.6

const subscribeToNothing = () => () => undefined

/** Plays a scene step by step: once when it comes into view, and again when it is asked to. `wait` is how
 * long the first time holds, for a scene that comes after another. */
export const useScene = <Place extends HTMLElement = HTMLButtonElement>(wait = 0) => {
  const [played, setPlayed] = useState(0)
  const [isAsked, setIsAsked] = useState(false)
  // The page made ahead does not know who wants less motion: the browser says it.
  const isStill = useSyncExternalStore(subscribeToNothing, isCalm, () => false)
  const [hasPlayed, setHasPlayed] = useState(false)
  const [isSeen, setIsSeen] = useState(false)
  const place = useRef<Place>(null)

  // Who wants less motion sees it already right, until they ask to see it happen.
  const step = isStill && !isAsked ? DONE : played

  useEffect(() => {
    const element = place.current

    if (element === null || isSeen) return

    const observer = new IntersectionObserver(
      (entries) => setIsSeen(entries.some(({ isIntersecting }) => isIntersecting)),
      { threshold: IN_VIEW },
    )

    observer.observe(element)

    return () => observer.disconnect()
  }, [isSeen])

  useEffect(() => {
    const time = STEP_MS[step]

    if (!isSeen || time === undefined) return

    const hold = step === 0 && !hasPlayed ? wait : 0

    const timer = setTimeout(() => {
      setHasPlayed(true)
      setPlayed((current) => current + 1)
    }, time + hold)

    return () => clearTimeout(timer)
  }, [step, isSeen, hasPlayed, wait])

  const play = () => {
    if (step !== DONE) return

    setIsAsked(true)
    setPlayed(0)
  }

  /** Passing over it is not asking for it, for who wants less motion. */
  const hover = () => {
    if (!isCalm()) play()
  }

  return { place, step, isBroken: step < FIX_STEP, play, hover }
}
