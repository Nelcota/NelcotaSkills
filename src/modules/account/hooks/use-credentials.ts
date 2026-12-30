import { useState } from 'react'

import { checkEmail } from '#shared/form'
import type { FieldProblem } from '#shared/ui'

import type { CredentialProblems, Credentials } from '../account.types'

const NO_PROBLEMS: CredentialProblems = { email: null, password: null }

/** An e-mail and a password being typed, and what is wrong with them after a try. */
export const useCredentials = (checkPassword: (password: string) => FieldProblem | null) => {
  const [credentials, setCredentials] = useState<Credentials>({ email: '', password: '' })
  const [problems, setProblems] = useState(NO_PROBLEMS)

  const change = (field: keyof Credentials) => (value: string) => {
    setCredentials((current) => ({ ...current, [field]: value }))
    setProblems((current) => ({ ...current, [field]: null }))
  }

  const check = () => {
    const found = {
      email: checkEmail(credentials.email),
      password: checkPassword(credentials.password),
    }

    setProblems(found)

    return found.email === null && found.password === null
  }

  return {
    credentials: { ...credentials, email: credentials.email.trim() },
    typed: credentials,
    problems,
    /** Both are right as typed, even before a try. */
    isComplete:
      checkEmail(credentials.email) === null && checkPassword(credentials.password) === null,
    changeEmail: change('email'),
    changePassword: change('password'),
    check,
  }
}

export type CredentialFields = ReturnType<typeof useCredentials>
