import { type SyntheticEvent, useState } from 'react'

import { backend, useAction } from '#shared/backend'
import { focusFirstError, focusTitle } from '#shared/form'
import { t } from '#shared/i18n'
import type { FieldProblem } from '#shared/ui'

import { checkCode, cleanCode } from '../account.service'
import type { Credentials } from '../account.types'

/** The code of the e-mail: what was typed, what is wrong with it and the try. */
export const useCode = (credentials: Credentials, onExpired: () => void) => {
  const [code, setCode] = useState('')
  const [problem, setProblem] = useState<FieldProblem | null>(null)
  const { isBusy, error, run } = useAction<'expired-code' | 'wrong-code'>()

  const ask = async () => {
    const outcome = await run(() => backend.account.confirmEmail({ ...credentials, code }))

    if (outcome.ok) return 'done'

    if (outcome.error === 'wrong-code') {
      setProblem({ problem: t('account.codeWrong'), fix: t('account.codeWrongFix') })
    }

    return outcome.error
  }

  const submit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault()

    const form = event.currentTarget
    const found = checkCode(code)

    setProblem(found)

    const answer = found === null ? await ask() : null

    if (answer === 'done') {
      focusTitle()

      return
    }

    if (answer === 'expired-code') {
      onExpired()

      return
    }

    focusFirstError(form)
  }

  const change = (text: string) => {
    setProblem(null)
    setCode(cleanCode(text))
  }

  return { code, problem, isBusy, error, change, submit }
}
