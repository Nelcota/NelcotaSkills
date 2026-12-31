import { t } from '#shared/i18n'
import { BusyButton, Notice } from '#shared/ui'

import { LinkFailure } from './link-failure'

type LockedOutProps = {
  isBusy: boolean
  error: string | null
}

/** After too many wrong passwords: wait, or enter right away with a link. */
export const LockedOut = ({ isBusy, error }: LockedOutProps) => {
  return (
    <>
      <Notice title={t('account.tooManyAttempts')}>{t('account.tooManyAttemptsHint')}</Notice>

      <BusyButton
        isBusy={isBusy}
        busyLabel={t('account.sending')}
        className="button w-full button-light"
      >
        {t('account.receiveLink')}
      </BusyButton>

      <LinkFailure error={error} />
    </>
  )
}
