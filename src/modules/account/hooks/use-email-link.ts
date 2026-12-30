import { useNavigate } from '@tanstack/react-router'
import { useEffect, useEffectEvent, useRef, useState } from 'react'

import { backend, type SecondStepProblem, useAction } from '#shared/backend'
import { focusTitle } from '#shared/form'

import type { LinkAnswer } from '../account.types'

/** Opens the link the address names, once: opening it spends it. */
export const useEmailLink = (token: string) => {
  const navigate = useNavigate()
  const opened = useRef<string | null>(null)
  const { error, run } = useAction<'expired-link' | SecondStepProblem>()
  const [answer, setAnswer] = useState<LinkAnswer | null>(null)
  const [needsCode, setNeedsCode] = useState(false)

  const land = async (next: LinkAnswer) => {
    if (next.purpose === 'sign-in') {
      await navigate({ to: '/minhas-skills', replace: true })

      return
    }

    setAnswer(next)
    focusTitle()
  }

  const open = async () => {
    const outcome = await run(() => backend.account.openEmailLink({ token }))

    if (outcome.ok) {
      await land(outcome.value)

      return
    }

    if (outcome.error !== 'needs-code') return

    setNeedsCode(true)
    focusTitle()
  }

  /** The same link again, now with the second step. */
  const openWithCode = async (code: string) => {
    const outcome = await backend.account.openEmailLink({ token, code })

    if (outcome.ok) await land(outcome.value)

    return outcome
  }

  const openOnce = useEffectEvent(async () => {
    if (opened.current === token) return

    opened.current = token
    await open()
  })

  useEffect(() => void openOnce(), [token])

  return { answer, error, needsCode, retry: open, openWithCode }
}
