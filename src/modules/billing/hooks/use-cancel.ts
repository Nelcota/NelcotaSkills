import { useNavigate } from '@tanstack/react-router'
import { useState, type SubmitEvent } from 'react'

import { backend, useAction } from '#shared/backend'

export type CancelWay = 'refund' | 'stop'

/** Stops the renewal or gives the money back, then returns to the subscription. */
export const useCancel = (initial: CancelWay) => {
  const [way, setWay] = useState(initial)
  // Stays busy after it is done, until the subscription opens.
  const [isDone, setIsDone] = useState(false)
  const { isBusy, error, run, clearError } = useAction<'too-late'>()
  const navigate = useNavigate()

  const cancel = async () => {
    const { askRefund, stopRenewal } = backend.billing
    const outcome = await run(() => (way === 'refund' ? askRefund() : stopRenewal()))

    if (!outcome.ok) return

    setIsDone(true)
    await navigate({ to: '/assinatura' })
  }

  return {
    way,
    isBusy: isBusy || isDone,
    error,
    choose: (next: CancelWay) => {
      setWay(next)
      clearError()
    },
    submit: async (event: SubmitEvent<HTMLFormElement>) => {
      event.preventDefault()

      if (!isBusy && !isDone) await cancel()
    },
    leave: () => void navigate({ to: '/assinatura' }),
  }
}
