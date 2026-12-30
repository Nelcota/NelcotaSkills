import { useState, type SubmitEvent } from 'react'

import { backend, useAction } from '#shared/backend'
import { checkEmail, checkPassword, focusFirstError, focusTitle } from '#shared/form'
import { t } from '#shared/i18n'
import type { FieldProblem } from '#shared/ui'

type Problems = { email: FieldProblem | null; password: FieldProblem | null }

const NO_PROBLEMS: Problems = { email: null, password: null }

const checkNewEmail = (email: string, current: string): FieldProblem | null => {
  if (email === '') {
    return { problem: t('billing.emailMissing'), fix: t('form.typeToContinue') }
  }

  if (email.toLowerCase() === current.toLowerCase()) {
    return { problem: t('billing.emailSame'), fix: t('billing.emailSameFix') }
  }

  return checkEmail(email)
}

const findProblems = (email: string, password: string, current: string): Problems => ({
  email: checkNewEmail(email, current),
  password: checkPassword(password),
})

const readRefusal = (error: string): Problems | null => {
  if (error === 'email-taken') {
    const problem = { problem: t('billing.emailTaken'), fix: t('billing.emailTakenFix') }

    return { ...NO_PROBLEMS, email: problem }
  }

  if (error !== 'wrong-password') return null

  const problem = { problem: t('billing.wrongPassword'), fix: t('billing.wrongPasswordFix') }

  return { ...NO_PROBLEMS, password: problem }
}

/** Asks for the link that confirms a new address. The old one works until it is opened. */
export const useChangeEmail = (current: string) => {
  const [{ email, password }, setTyped] = useState({ email: '', password: '' })
  const [problems, setProblems] = useState(NO_PROBLEMS)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const { isBusy, error, run } = useAction<'email-taken' | 'wrong-password'>()

  const send = async (form: HTMLFormElement) => {
    const next = email.trim()
    const found = findProblems(next, password, current)

    if (found.email !== null || found.password !== null) {
      setProblems(found)
      focusFirstError(form)

      return
    }

    const outcome = await run(() => backend.account.changeEmail({ email: next, password }))

    if (outcome.ok) {
      setSentTo(next)
      focusTitle()

      return
    }

    const refusal = readRefusal(outcome.error)

    if (refusal === null) return

    setProblems(refusal)
    focusFirstError(form)
  }

  return {
    email,
    password,
    problems,
    sentTo,
    isBusy,
    error,
    change: (field: keyof Problems, value: string) => {
      setTyped((fields) => ({ ...fields, [field]: value }))
      setProblems((found) => ({ ...found, [field]: null }))
    },
    submit: async (event: SubmitEvent<HTMLFormElement>) => {
      event.preventDefault()

      if (!isBusy) await send(event.currentTarget)
    },
    sendAgain: () => run(() => backend.account.changeEmail({ email: email.trim(), password })),
    correct: () => {
      setSentTo(null)
      focusTitle()
    },
  }
}

export type ChangeEmail = ReturnType<typeof useChangeEmail>
