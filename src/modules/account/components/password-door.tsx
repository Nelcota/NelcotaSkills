import { FailureNotice } from '#shared/form'
import { t } from '#shared/i18n'
import { BusyButton, PasswordField } from '#shared/ui'

import type { LinkPurpose } from '../account.types'
import type { CredentialFields } from '../hooks/use-credentials'
import { ForgotButton } from './forgot-button'

type PasswordDoorProps = {
  fields: CredentialFields
  error: string | null
  isBusy: boolean
  onType: () => void
  onAskLink: (purpose: LinkPurpose) => void
}

const isUnreachable = (error: string | null) => error === 'offline' || error === 'unavailable'

const describeAnswer = (error: string | null) => {
  if (error !== 'wrong-credentials') return null

  return { problem: t('account.wrongCredentials'), fix: t('account.wrongCredentialsFix') }
}

/** The password, the button that enters and the two ways out of a forgotten one. */
export const PasswordDoor = ({
  fields,
  error,
  isBusy,
  onType,
  onAskLink,
}: PasswordDoorProps) => {
  return (
    <>
      <PasswordField
        id="senha"
        label={t('account.password')}
        autoComplete="current-password"
        value={fields.typed.password}
        onChange={(value) => {
          onType()
          fields.changePassword(value)
        }}
        error={fields.problems.password ?? describeAnswer(error)}
        aside={<ForgotButton onClick={() => onAskLink('new-password')} />}
      />

      <BusyButton
        isBusy={isBusy}
        busyLabel={t('account.entering')}
        className="button w-full button-light"
      >
        {t(isUnreachable(error) ? 'ui.retry' : 'account.signIn')}
      </BusyButton>

      <FailureNotice
        error={error}
        title={t('account.signInUnavailable')}
      />

      <button
        type="button"
        onClick={() => onAskLink('sign-in')}
        className="button w-full button-outline"
      >
        {t('account.receiveLinkByEmail')}
      </button>
    </>
  )
}
