import { type SubmitEvent, useState } from 'react'

import { type Outcome, useAction } from '#shared/backend'
import { focusFirstError } from '#shared/form'
import { t } from '#shared/i18n'
import type { FieldProblem } from '#shared/ui'

import { checkCode, cleanCode } from '../account.service'

/** Tries the door again, now with the code. */
export type SendCode = (code: string) => Promise<Outcome<unknown, string>>

const MAX_RECOVERY = 9

const describe = (error: string | null, isRecovery: boolean): FieldProblem | null => {
  if (error === 'too-many') {
    return { problem: t('account.tooManyAttempts'), fix: t('account.secondTooManyFix') }
  }

  if (error !== 'wrong-code') return null

  return {
    problem: t('account.codeWrong'),
    fix: t(isRecovery ? 'account.recoveryWrongFix' : 'account.secondWrongFix'),
  }
}

/** After the right password or link: the code of the app, or one of the codes kept for a lost phone. */
export const useSecondStep = (onCode: SendCode) => {
  const [code, setCode] = useState('')
  const [isRecovery, setIsRecovery] = useState(false)
  const [found, setFound] = useState<FieldProblem | null>(null)
  const { isBusy, error, run, clearError } = useAction<string>()

  const change = (text: string) => {
    setFound(null)
    clearError()
    setCode(isRecovery ? text.trim().slice(0, MAX_RECOVERY) : cleanCode(text))
  }

  const swap = () => {
    setCode('')
    setFound(null)
    clearError()
    setIsRecovery(!isRecovery)
  }

  const check = () => {
    if (!isRecovery) return checkCode(code)

    if (code.length === MAX_RECOVERY) return null

    return { problem: t('account.recoveryShort'), fix: t('account.recoveryShortFix') }
  }

  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    const form = event.currentTarget
    const missing = check()

    event.preventDefault()

    if (isBusy) return

    setFound(missing)

    const outcome = missing === null ? await run(() => onCode(code)) : null

    if (outcome?.ok !== true) focusFirstError(form)
  }

  const problem = found ?? describe(error, isRecovery)

  return { code, isRecovery, problem, error, isBusy, change, swap, submit }
}
