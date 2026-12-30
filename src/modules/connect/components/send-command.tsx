import { useState } from 'react'

import { backend, useAction } from '#shared/backend'
import { FailureNotice } from '#shared/form'
import { t } from '#shared/i18n'
import { BusyButton, Icon } from '#shared/ui'

type SendCommandProps = {
  email: string
}

/** On a phone the command has nowhere to run: it goes by e-mail to the computer. */
export const SendCommand = ({ email }: SendCommandProps) => {
  const { isBusy, error, run } = useAction()
  const [isSent, setIsSent] = useState(false)

  const send = async () => {
    const outcome = await run(backend.devices.sendCommandByEmail)

    setIsSent(outcome.ok)
  }

  return (
    <div className="grid gap-4 md:hidden">
      {!isSent && (
        <BusyButton
          type="button"
          isBusy={isBusy}
          busyLabel={t('ui.sending')}
          onClick={() => void send()}
          className="button w-full button-light"
        >
          {t('connect.sendByEmail')}
        </BusyButton>
      )}

      <output
        className={isSent ? 'flex items-center gap-3 rounded-box bg-raised p-4' : 'hidden'}
      >
        <Icon
          name="check"
          className="size-5 shrink-0"
        />

        <span className="min-w-0 wrap-anywhere">
          {isSent && t('connect.sentTo', { email })}
        </span>
      </output>

      <FailureNotice
        error={error}
        title={t('connect.sendUnavailable')}
      />
    </div>
  )
}
