import { useState } from 'react'

import { backend, useAction } from '#shared/backend'

/** Asks for the link that sets a new password, once per visit. */
export const usePasswordLink = (email: string) => {
  const [isSent, setIsSent] = useState(false)
  const { isBusy, error, run } = useAction<'too-many'>()

  const ask = async () => {
    const outcome = await run(() =>
      backend.account.sendEmailLink({ email, purpose: 'new-password' }),
    )

    if (outcome.ok) setIsSent(true)
  }

  return { isSent, isBusy, error, send: () => void ask() }
}

export type PasswordLink = ReturnType<typeof usePasswordLink>
