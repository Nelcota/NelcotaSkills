import { useState } from 'react'

import { type Outcome, useAction } from '#shared/backend'

import { useCountdown } from './use-countdown'

const WAIT_SECONDS = 30
const MAX_SENT = 3

export type SendMessage = () => Promise<Outcome<null, 'too-many'>>

/** Sends the same message again: 30 seconds between two, three at most. */
export const useSendAgain = (onSend: SendMessage) => {
  const [sent, setSent] = useState(1)
  const { left, restart } = useCountdown(WAIT_SECONDS)
  const { isBusy, error, run } = useAction<'too-many'>()

  const isWaiting = left > 0 || isBusy

  const send = async () => {
    if (isWaiting) return

    const outcome = await run(onSend)

    if (!outcome.ok) return

    setSent((current) => current + 1)
    restart()
  }

  return {
    left,
    error,
    isWaiting,
    wasSent: sent > 1,
    isOver: sent >= MAX_SENT || error === 'too-many',
    send,
  }
}
