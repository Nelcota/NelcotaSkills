import { t } from '#shared/i18n'
import { Icon, Spinner } from '#shared/ui'

import type { ConnectProblem } from '../connect.types'

type ConnectStatusProps = {
  isWaiting: boolean
  problem: ConnectProblem | null
}

const PROBLEMS = {
  'no-assistant': { title: 'connect.noneTitle', text: 'connect.noneText' },
  denied: { title: 'connect.deniedTitle', text: 'connect.deniedText' },
  offline: { title: 'ui.offlineTitle', text: 'connect.offlineText' },
  unavailable: { title: 'connect.unavailableTitle', text: 'connect.unavailableText' },
} as const

/** Under the command: what is being waited for, or what went wrong and how to go on. */
export const ConnectStatus = ({ isWaiting, problem }: ConnectStatusProps) => {
  if (problem !== null && problem !== 'slow') {
    const { title, text } = PROBLEMS[problem]

    return (
      <div
        role="alert"
        className="flex animate-enter gap-3 px-4.5 pt-1 pb-4.5"
      >
        <Icon
          name="warning"
          className="mt-0.5 size-5 shrink-0 text-info"
        />

        <div>
          <p className="font-semibold">{t(title)}</p>

          <p className="text-note text-muted">{t(text)}</p>
        </div>
      </div>
    )
  }

  if (!isWaiting) return null

  return (
    <output className="flex animate-enter items-center gap-3 px-4.5 pt-1 pb-4.5 text-note text-muted">
      <Spinner />

      {t(problem === 'slow' ? 'connect.slow' : 'connect.waiting')}
    </output>
  )
}
