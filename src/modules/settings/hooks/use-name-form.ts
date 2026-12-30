import { type SubmitEvent, useState } from 'react'

import { backend, useAction } from '#shared/backend'
import { focusFirstError } from '#shared/form'
import { t } from '#shared/i18n'

/** The name of the account: what is typed, what is wrong with it and the try. */
export const useNameForm = (saved: string, onSaved: () => void) => {
  const [name, setName] = useState(saved)
  const [isMissing, setIsMissing] = useState(false)
  const { isBusy, error, run } = useAction()

  const change = (value: string) => {
    setName(value)
    setIsMissing(false)
  }

  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    const form = event.currentTarget
    const clean = name.trim().replaceAll(/\s+/g, ' ')

    event.preventDefault()

    if (isBusy) return

    if (clean === '') {
      setIsMissing(true)
      focusFirstError(form)

      return
    }

    const outcome = await run(() => backend.account.saveName(clean))

    if (!outcome.ok) return

    onSaved()
  }

  const problem = isMissing
    ? { problem: t('settings.nameMissing'), fix: t('settings.nameFix') }
    : null

  return { name, problem, error, isBusy, change, submit }
}
