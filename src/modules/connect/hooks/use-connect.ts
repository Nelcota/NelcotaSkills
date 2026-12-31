import { useEffect, useEffectEvent, useRef, useState } from 'react'

import { backend, useAction } from '#shared/backend'
import { focusTitle } from '#shared/form'

import type { ConnectProblem, ConnectStep } from '../connect.types'

const ASK_EVERY_MS = 2000
/** After a minute with no answer, says where to look. */
const TRIES_BEFORE_SLOW = 30

/**
 * Waits for the command to run somewhere, from the moment it was copied. A computer that already
 * ran it opens the page with its code: then it says whose computer it is, and waits from the start.
 */
const useRequest = (code: string | null, onFound: (step: ConnectStep) => void) => {
  const claimed = useRef<string | null>(null)
  const [isWaiting, setIsWaiting] = useState(code !== null)
  const [tries, setTries] = useState(0)
  const [problem, setProblem] = useState<ConnectProblem | null>(null)

  /** False when the code of the address does not work anymore. */
  const claim = async () => {
    if (code === null || claimed.current === code) return true

    const outcome = await backend.devices.claimRequest(code)

    if (outcome.ok) {
      claimed.current = code

      return true
    }

    setProblem(outcome.error === 'expired-code' ? 'slow' : outcome.error)
    setIsWaiting(false)

    return false
  }

  const ask = useEffectEvent(async () => {
    if (!(await claim())) return

    const outcome = await backend.devices.findRequest()

    setTries((current) => current + 1)
    setProblem(outcome.ok ? null : outcome.error)

    if (!outcome.ok || outcome.value === null) return

    setIsWaiting(false)
    onFound({ name: 'authorize', request: outcome.value })
  })

  // Each answer sets the timer of the next question, so two never run at once.
  useEffect(() => {
    if (!isWaiting) return undefined

    const timer = setTimeout(() => void ask(), ASK_EVERY_MS)

    return () => clearTimeout(timer)
  }, [isWaiting, tries])

  const start = () => {
    setIsWaiting(true)
    setTries(0)
    setProblem(null)
  }

  const isSlow = problem === null && tries >= TRIES_BEFORE_SLOW

  return { isWaiting, start, setProblem, problem: isSlow ? ('slow' as const) : problem }
}

/** The way from the command to a connected computer. */
export const useConnect = (code: string | null) => {
  const [step, setStep] = useState<ConnectStep>({ name: 'command' })
  const allowing = useAction()
  const denying = useAction()

  const goTo = (next: ConnectStep) => {
    setStep(next)
    focusTitle()
  }

  const request = useRequest(code, goTo)

  const goBack = (problem: ConnectProblem) => {
    request.setProblem(problem)
    goTo({ name: 'command' })
  }

  // One answer at a time: the other button waits.
  const isAnswering = allowing.isBusy || denying.isBusy

  const allow = async () => {
    if (isAnswering || step.name !== 'authorize') return

    const outcome = await allowing.run(() => backend.devices.allow(step.request.id))

    if (!outcome.ok) return

    const device = outcome.value

    if (device.assistants.length === 0) {
      goBack('no-assistant')

      return
    }

    goTo({ name: 'connected', device })
  }

  const deny = async () => {
    if (isAnswering) return

    const outcome = await denying.run(backend.devices.deny)

    if (outcome.ok) goBack('denied')
  }

  return {
    step,
    isWaiting: request.isWaiting,
    problem: request.problem,
    onCopy: request.start,
    allow,
    deny,
    isAllowing: allowing.isBusy,
    isDenying: denying.isBusy,
    answerError: allowing.error ?? denying.error,
  }
}

export type Connect = ReturnType<typeof useConnect>
