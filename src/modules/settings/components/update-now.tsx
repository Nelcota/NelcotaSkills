import { useState } from 'react'

import { backend, useAction } from '#shared/backend'
import { FailureNotice } from '#shared/form'
import { t } from '#shared/i18n'
import { BusyButton, Icon } from '#shared/ui'

/** Who turned the automatic updates off asks for them here. */
export const UpdateNow = () => {
  const { isBusy, error, run } = useAction()
  const [isDone, setIsDone] = useState(false)

  const update = async () => {
    const outcome = await run(backend.account.updateSkills)

    setIsDone(outcome.ok)
  }

  return (
    <div>
      <BusyButton
        type="button"
        isBusy={isBusy}
        busyLabel={t('settings.updating')}
        onClick={() => void update()}
        className="button button-small button-outline"
      >
        <Icon
          name={isDone ? 'check' : 'refresh'}
          className="size-5"
        />

        <span aria-live="polite">{t(isDone ? 'settings.updated' : 'settings.updateNow')}</span>
      </BusyButton>

      <FailureNotice
        error={error}
        title={t('settings.updateFailed')}
      />
    </div>
  )
}
