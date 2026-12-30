import { useId } from 'react'

import { backend, readSettings, type Settings, useAction, useSession } from '#shared/backend'
import { FailureNotice } from '#shared/form'
import { t } from '#shared/i18n'

type Choice = Exclude<keyof Settings, 'avatarColor' | 'theme'>

type SettingSwitchProps = {
  /** Which choice of the account it turns on and off. */
  choice: Choice
  name: string
  text: string
}

/** One choice that is on or off, saved as soon as it is pressed. */
export const SettingSwitch = ({ choice, name, text }: SettingSwitchProps) => {
  const textId = useId()
  const session = useSession()
  const { isBusy, error, run } = useAction()

  const saved = readSettings(session)[choice]
  const isOn = isBusy ? !saved : saved

  const flip = async () => {
    if (isBusy) return

    await run(() => backend.account.saveSettings({ [choice]: !saved }))
  }

  return (
    <div>
      <button
        type="button"
        role="switch"
        aria-checked={isOn}
        aria-describedby={textId}
        onClick={() => void flip()}
        className="group flex min-h-11 w-full items-center justify-between gap-4 text-left"
      >
        {name}
        <span className="switch" />
      </button>

      <p
        id={textId}
        className="max-w-form text-note text-pretty text-muted"
      >
        {text}
      </p>

      <FailureNotice
        error={error}
        title={t('settings.failed')}
        reassurance={t('settings.mailSafe')}
      />
    </div>
  )
}
