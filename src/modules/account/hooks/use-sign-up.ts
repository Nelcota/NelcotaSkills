import type { SyntheticEvent } from 'react'

import { backend, useAction } from '#shared/backend'
import { focusFirstError } from '#shared/form'

import type { CredentialFields } from './use-credentials'

/** Sends the form of a new account, once its fields are right. */
export const useSignUp = (fields: CredentialFields, onSent: () => void) => {
  const { isBusy, error, run, clearError } = useAction<'email-taken' | 'google-account'>()

  const submit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault()

    const form = event.currentTarget
    const isReady = fields.check()
    const outcome = isReady
      ? await run(() => backend.account.signUp(fields.credentials.email))
      : null

    if (outcome?.ok === true) {
      onSent()

      return
    }

    focusFirstError(form)
  }

  return { isBusy, error, submit, clearError }
}
