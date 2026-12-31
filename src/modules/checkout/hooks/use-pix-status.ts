import { useEffect, useEffectEvent, useRef, useState } from 'react'

import { backend, type PixCharge, type PixStatus } from '#shared/backend'
import { focusTitle } from '#shared/form'

const ASK_EVERY_MS = 1500
const TICK_MS = 1000

/** Asks the bank about the code until it is paid, refused or too old, and says how long it lasts. */
export const usePixStatus = (charge: PixCharge) => {
  const [status, setStatus] = useState<PixStatus>('waiting')
  const isAsking = useRef(false)
  const [now, setNow] = useState(() => Date.now())

  const timeLeft = charge.expiresAt - now
  const isOpen = status === 'waiting' && timeLeft > 0

  const ask = useEffectEvent(async () => {
    // On a slow connection the answer takes longer than the wait: one question at a time.
    if (isAsking.current) return

    isAsking.current = true

    const outcome = await backend.billing.readPix()

    isAsking.current = false

    if (!outcome.ok || outcome.value === 'waiting') return

    setStatus(outcome.value)
    focusTitle()
  })

  useEffect(() => {
    if (!isOpen) return undefined

    const asking = setInterval(() => void ask(), ASK_EVERY_MS)
    const ticking = setInterval(() => setNow(Date.now()), TICK_MS)

    return () => {
      clearInterval(asking)
      clearInterval(ticking)
    }
  }, [isOpen])

  const isTooOld = status === 'waiting' && !isOpen

  return { status: isTooOld ? 'expired' : status, timeLeft }
}
