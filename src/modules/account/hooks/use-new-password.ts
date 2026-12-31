import { type SyntheticEvent, useState } from 'react'

import { backend, type SecondStepProblem, useAction } from '#shared/backend'
import { checkNewPassword, focusFirstError } from '#shared/form'
import { t } from '#shared/i18n'
import type { FieldProblem } from '#shared/ui'

type NewPasswordSteps = {
  onSaved: () => void
  onExpired: () => void
}

/** Saves the password the link of the e-mail allows, which opens the account. */
export const useNewPassword = (token: string, { onSaved, onExpired }: NewPasswordSteps) => {
  const [password, setPassword] = useState('')
  const [problem, setProblem] = useState<FieldProblem | null>(null)
  const { isBusy, error, run } = useAction<
    'expired-link' | 'same-password' | SecondStepProblem
  >()
  const [needsCode, setNeedsCode] = useState(false)

  /** The same password again, now with the second step. */
  const saveWithCode = async (code: string) => {
    const outcome = await backend.account.setPassword({ token, password, code })

    if (outcome.ok) onSaved()

    return outcome
  }

  const save = async () => {
    const outcome = await run(() => backend.account.setPassword({ token, password }))

    if (outcome.ok) {
      onSaved()

      return
    }

    if (outcome.error === 'needs-code') setNeedsCode(true)

    if (outcome.error === 'expired-link') onExpired()

    if (outcome.error === 'same-password') {
      setProblem({ problem: t('account.samePassword'), fix: t('account.samePasswordFix') })
    }
  }

  const submit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault()

    const form = event.currentTarget
    const found = checkNewPassword(password)

    setProblem(found)

    if (found === null) await save()

    focusFirstError(form)
  }

  const change = (text: string) => {
    setProblem(null)
    setPassword(text)
  }

  const back = () => setNeedsCode(false)

  return { password, problem, isBusy, error, needsCode, change, submit, saveWithCode, back }
}
