import { type RefObject, useEffect, useEffectEvent } from 'react'

import { isCalm } from '#shared/ui'

import { type Arrival, watchArrival } from './scroll-loop'

/** Moves an element with the scroll. Who asked for less motion finds it in its place. */
export const useArrival = (
  ref: RefObject<HTMLElement | null>,
  { from, length, onProgress }: Arrival,
) => {
  const tell = useEffectEvent(onProgress)

  useEffect(() => {
    const element = ref.current

    if (element === null) return

    if (isCalm()) {
      tell(1)

      return
    }

    return watchArrival(element, { from, length, onProgress: (progress) => tell(progress) })
  }, [ref, from, length])
}
