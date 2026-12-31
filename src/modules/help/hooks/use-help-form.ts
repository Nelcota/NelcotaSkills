import { type SubmitEvent, useState } from 'react'

import { backend, type HelpTicket, useAction, useSession } from '#shared/backend'
import { focusFirstError, focusTitle } from '#shared/form'

import { EMPTY_DRAFT, findProblems } from '../help.service'
import type { HelpDraft, HelpProblems } from '../help.types'

/** Takes the person to the first thing to fix. The topics are one group, so its first choice. */
const focusProblem = (form: HTMLFormElement, { topic }: HelpProblems) => {
  if (topic === undefined) {
    focusFirstError(form)

    return
  }

  form.querySelector<HTMLInputElement>('input[name="topic"]')?.focus()
}

/** The message being written, what is wrong with it and, once sent, its ticket. */
export const useHelpForm = () => {
  const session = useSession()
  const { isBusy, error, run, clearError } = useAction()
  const [draft, setDraft] = useState(EMPTY_DRAFT)
  const [problems, setProblems] = useState<HelpProblems>({})
  const [ticket, setTicket] = useState<HelpTicket | null>(null)

  const change = (part: Partial<HelpDraft>) => {
    const kept = Object.entries(problems).filter(([field]) => !Object.hasOwn(part, field))

    setDraft({ ...draft, ...part })
    setProblems(Object.fromEntries(kept))
  }

  const send = async (form: HTMLFormElement) => {
    const email = session?.account.email ?? draft.email.trim()
    const { topic, message } = draft
    const found = findProblems({ ...draft, email })

    setProblems(found)

    if (topic === null || Object.keys(found).length > 0) {
      clearError()
      focusProblem(form, found)

      return
    }

    const outcome = await run(() =>
      backend.help.sendMessage({ topic, message: message.trim(), email }),
    )

    if (!outcome.ok) return

    setTicket(outcome.value)
    setDraft(EMPTY_DRAFT)
    focusTitle()
  }

  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (!isBusy) await send(event.currentTarget)
  }

  const startAgain = () => {
    setTicket(null)
    focusTitle()
  }

  return { session, draft, problems, ticket, isBusy, error, change, submit, startAgain }
}

export type HelpForm = ReturnType<typeof useHelpForm>
