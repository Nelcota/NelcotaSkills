import { useId } from 'react'

import { FailureNotice } from '#shared/form'
import { t } from '#shared/i18n'
import { BusyButton, PasswordField } from '#shared/ui'

import { type Prove, useIdentity } from '../hooks/use-identity'
import { OpenBlock } from './open-block'

type IdentityCheckProps = {
  /** What is about to change, so the password is never typed without knowing why. */
  reason: string
  /** Does it, with the password as the proof. */
  onProve: Prove
}

/** Whoever finds the account open cannot change how it is protected: that takes the password. */
export const IdentityCheck = ({ reason, onProve }: IdentityCheckProps) => {
  const id = useId()
  const { password, problem, error, isBusy, change, submit } = useIdentity(onProve)

  return (
    <OpenBlock label={reason}>
      <form
        noValidate
        onSubmit={(event) => void submit(event)}
        className="grid max-w-form gap-5"
      >
        <p className="text-pretty">{reason}</p>

        <PasswordField
          id={id}
          label={t('settings.yourPassword')}
          autoComplete="current-password"
          value={password}
          onChange={change}
          error={problem}
        />

        <BusyButton
          isBusy={isBusy}
          busyLabel={t('ui.wait')}
          className="button button-small justify-self-start button-light"
        >
          {t('settings.continue')}
        </BusyButton>

        <FailureNotice
          error={error}
          title={t('settings.failed')}
          reassurance={t('settings.mailSafe')}
        />
      </form>
    </OpenBlock>
  )
}
