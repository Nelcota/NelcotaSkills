import type { SyntheticEvent } from 'react'

import { backend, useAction } from '#shared/backend'
import { focusFirstError } from '#shared/form'

import type { CredentialFields } from './use-credentials'
import { useLinkRequest } from './use-link-request'

/** Tries the password. After too many tries the same form sends a link instead. */
export const useSignIn = (
  fields: CredentialFields,
  { onLinkSent, onNeedsCode }: { onLinkSent: () => void; onNeedsCode: () => void },
) => {
  const { isBusy, error, run, clearError } = useAction<
    'google-account' | 'needs-code' | 'too-many' | 'wrong-code' | 'wrong-credentials'
  >()
  const link = useLinkRequest({
    email: fields.typed.email,
    purpose: 'sign-in',
    onSent: onLinkSent,
  })

  const isLocked = error === 'too-many'

  const enter = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault()

    const form = event.currentTarget
    const isReady = fields.check()
    const outcome = isReady ? await run(() => backend.account.signIn(fields.credentials)) : null

    if (outcome?.ok === false && outcome.error === 'needs-code') {
      onNeedsCode()

      return
    }

    if (outcome?.ok !== true) focusFirstError(form)
  }

  const clear = () => {
    link.clearProblem()

    if (!isLocked) clearError()
  }

  return { isBusy, error, isLocked, link, clear, submit: isLocked ? link.submit : enter }
}
