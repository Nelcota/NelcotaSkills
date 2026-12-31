import { type SubmitEvent, useState } from 'react'

import { backend, type Outcome, useAction } from '#shared/backend'
import { focusFirstError } from '#shared/form'
import { t } from '#shared/i18n'

const LENGTH = 6

/** The button that opens it all, and where the focus goes back to. */
export const TWO_STEPS_ID = 'two-steps-button'

/** What is open under the row, if anything. */
type Stage =
  | { name: 'closed' }
  /** The password comes first, whatever is about to change. */
  | { name: 'identity'; change: 'off' | 'on' | 'renew' }
  | { name: 'scan'; address: string }
  | { name: 'codes'; codes: string[] }

const DONE = { ok: true, value: null } as const

type Answer = Promise<Outcome<Stage, 'wrong-password'>>

/** What the password opens, and the stage that comes after it. */
const CHANGES = {
  on: async (password: string): Answer => {
    const started = await backend.account.startTwoSteps(password)

    return started.ok ? { ok: true, value: { name: 'scan', address: started.value } } : started
  },
  off: async (password: string): Answer => {
    const stopped = await backend.account.stopTwoSteps(password)

    return stopped.ok ? { ok: true, value: { name: 'closed' } } : stopped
  },
  renew: async (password: string): Answer => {
    const renewed = await backend.account.renewRecoveryCodes(password)

    return renewed.ok ? { ok: true, value: { name: 'codes', codes: renewed.value } } : renewed
  },
} as const

const PROBLEMS = {
  'wrong-code': { problem: 'settings.codeWrong', fix: 'settings.codeWrongFix' },
  'too-many': { problem: 'settings.codeTooMany', fix: 'settings.codeTooManyFix' },
} as const

const describe = (error: string | null) => {
  if (error !== 'wrong-code' && error !== 'too-many') return null

  const { problem, fix } = PROBLEMS[error]

  return { problem: t(problem), fix: t(fix) }
}

const describeMissing = () => ({
  problem: t('settings.codeMissing'),
  fix: t('settings.codeMissingFix'),
})

/** The second step of signing in: on, off, and the codes that open the account without the phone. */
export const useTwoSteps = () => {
  const { isBusy, error, run, clearError } = useAction<'too-many' | 'wrong-code'>()
  const [stage, setStage] = useState<Stage>({ name: 'closed' })
  const [code, setCode] = useState('')
  const [isIncomplete, setIsIncomplete] = useState(false)

  const go = (next: Stage) => {
    setStage(next)
    setCode('')
    setIsIncomplete(false)
    clearError()
  }

  const close = () => {
    go({ name: 'closed' })
    document.getElementById(TWO_STEPS_ID)?.focus()
  }

  const change = (value: string) => {
    setCode(value.replaceAll(/\D/g, '').slice(0, LENGTH))
    setIsIncomplete(false)
    clearError()
  }

  const prove = async (password: string): Promise<Outcome<null, 'wrong-password'>> => {
    if (stage.name !== 'identity') return DONE

    const answer = await CHANGES[stage.change](password)

    if (!answer.ok) return answer

    if (answer.value.name === 'closed') {
      close()

      return DONE
    }

    go(answer.value)

    return DONE
  }

  const confirm = async (event: SubmitEvent<HTMLFormElement>) => {
    const form = event.currentTarget

    event.preventDefault()

    if (isBusy) return

    if (code.length < LENGTH) {
      setIsIncomplete(true)
      focusFirstError(form)

      return
    }

    const outcome = await run(() => backend.account.confirmTwoSteps(code))

    if (outcome.ok) {
      go({ name: 'codes', codes: outcome.value })

      return
    }

    focusFirstError(form)
  }

  const problem = isIncomplete ? describeMissing() : describe(error)

  return { stage, code, problem, error, isBusy, go, change, close, prove, confirm }
}

export type TwoSteps = ReturnType<typeof useTwoSteps>
