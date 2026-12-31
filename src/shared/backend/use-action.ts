import { useState } from 'react'

import type { CommonFailure, Outcome } from '#contract'

/** Asks the backend for something and keeps what the screen shows meanwhile: busy, or why it failed. */
export const useAction = <Failure extends string = never>() => {
  const [isBusy, setIsBusy] = useState(false)
  const [error, setError] = useState<CommonFailure | Failure | null>(null)

  const run = async <Value>(ask: () => Promise<Outcome<Value, Failure>>) => {
    setIsBusy(true)
    setError(null)

    try {
      const outcome = await ask()

      if (!outcome.ok) setError(outcome.error)

      return outcome
    } finally {
      setIsBusy(false)
    }
  }

  return { isBusy, error, run, clearError: () => setError(null) }
}
