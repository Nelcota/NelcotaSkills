import { type SubmitEvent, useState } from 'react'

import { type Outcome, useAction } from '#shared/backend'
import { checkPassword, focusFirstError } from '#shared/form'
import { t } from '#shared/i18n'
import type { FieldProblem } from '#shared/ui'

/** Does something with the password as the proof. */
export type Prove = (password: string) => Promise<Outcome<null, 'wrong-password'>>

/** The password typed as a proof, what is wrong with it and the try. */
export const useIdentity = (onProve: Prove) => {
  const [password, setPassword] = useState('')
  const [missing, setMissing] = useState<FieldProblem | null>(null)
  const { isBusy, error, run, clearError } = useAction<'wrong-password'>()

  const wrong =
    error === 'wrong-password'
      ? { problem: t('billing.wrongPassword'), fix: t('billing.wrongPasswordFix') }
      : null

  const change = (value: string) => {
    setPassword(value)
    setMissing(null)
    clearError()
  }

  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    const form = event.currentTarget
    const found = checkPassword(password)

    event.preventDefault()

    if (isBusy) return

    setMissing(found)

    const outcome = found === null ? await run(() => onProve(password)) : null

    if (outcome?.ok !== true) focusFirstError(form)
  }

  return { password, problem: missing ?? wrong, error, isBusy, change, submit }
}
