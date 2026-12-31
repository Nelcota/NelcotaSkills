import { useState, type SubmitEvent } from 'react'

import { backend, type Plan, useAction } from '#shared/backend'
import { focusFirstError } from '#shared/form'

/** Changes to a plan only after the person authorizes its price. */
export const useChangePlan = (plan: Plan, onDone: () => void) => {
  const [isAuthorized, setIsAuthorized] = useState(false)
  const [isMissing, setIsMissing] = useState(false)
  const { isBusy, error, run } = useAction()

  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (isBusy) return

    if (!isAuthorized) {
      setIsMissing(true)
      focusFirstError(event.currentTarget)

      return
    }

    const outcome = await run(() => backend.billing.changePlan(plan))

    if (outcome.ok) onDone()
  }

  return {
    plan,
    isAuthorized,
    isMissing,
    isBusy,
    error,
    submit,
    authorize: (isChecked: boolean) => {
      setIsAuthorized(isChecked)
      setIsMissing(false)
    },
  }
}
