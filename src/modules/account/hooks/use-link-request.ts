import { type SyntheticEvent, useState } from 'react'

import { backend, useAction } from '#shared/backend'
import { checkEmail, focusFirstError } from '#shared/form'
import type { FieldProblem } from '#shared/ui'

import type { LinkPurpose } from '../account.types'

type LinkRequest = {
  email: string
  purpose: LinkPurpose
  onSent: () => void
}

/** Asks for a link by e-mail, once the address is right. */
export const useLinkRequest = ({ email, purpose, onSent }: LinkRequest) => {
  const [problem, setProblem] = useState<FieldProblem | null>(null)
  const { isBusy, error, run } = useAction<'too-many'>()

  const submit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault()

    const form = event.currentTarget
    const found = checkEmail(email)

    setProblem(found)

    if (found !== null) {
      focusFirstError(form)

      return
    }

    const outcome = await run(() =>
      backend.account.sendEmailLink({ email: email.trim(), purpose }),
    )

    if (outcome.ok) onSent()
  }

  return { problem, isBusy, error, submit, clearProblem: () => setProblem(null) }
}
