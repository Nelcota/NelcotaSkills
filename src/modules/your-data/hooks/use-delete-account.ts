import { useState, type SubmitEvent } from 'react'

import { backend, useAction } from '#shared/backend'
import { checkPassword, focusFirstError } from '#shared/form'
import { t } from '#shared/i18n'
import type { FieldProblem } from '#shared/ui'

type DeleteAccountInput = {
  hasPassword: boolean
  /** Says the account is going, before it is gone, and takes it back when it stays. */
  onLeaving: (isLeaving: boolean) => void
}

/** Deletes the account once the person proves it is theirs. */
export const useDeleteAccount = ({ hasPassword, onLeaving }: DeleteAccountInput) => {
  const [password, setPassword] = useState('')
  const [problem, setProblem] = useState<FieldProblem | null>(null)
  const { isBusy, error, run } = useAction<'active-subscription' | 'wrong-password'>()

  const refuse = (form: HTMLFormElement, found: FieldProblem) => {
    setProblem(found)
    focusFirstError(form)
  }

  const remove = async (form: HTMLFormElement) => {
    const missing = hasPassword ? checkPassword(password) : null

    if (missing !== null) {
      refuse(form, missing)

      return
    }

    onLeaving(true)

    const outcome = await run(() =>
      backend.account.deleteAccount(hasPassword ? password : null),
    )

    if (outcome.ok) return

    onLeaving(false)

    if (outcome.error === 'wrong-password') {
      refuse(form, {
        problem: t('yourData.wrongPassword'),
        fix: t('yourData.wrongPasswordFix'),
      })
    }
  }

  return {
    password,
    problem,
    isBusy,
    error,
    change: (value: string) => {
      setPassword(value)
      setProblem(null)
    },
    submit: async (event: SubmitEvent<HTMLFormElement>) => {
      event.preventDefault()

      if (!isBusy) await remove(event.currentTarget)
    },
  }
}
