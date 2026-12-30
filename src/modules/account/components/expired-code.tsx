import { Link } from '@tanstack/react-router'

import { backend, useAction } from '#shared/backend'
import { FailureNotice } from '#shared/form'
import { t } from '#shared/i18n'
import { BusyButton, Notice, Sentence } from '#shared/ui'

import { StepHeading } from './step-heading'

type ExpiredCodeProps = {
  email: string
  onSent: () => void
}

/** The code took too long: another one, or the way in for who already confirmed. */
export const ExpiredCode = ({ email, onSent }: ExpiredCodeProps) => {
  const { isBusy, error, run } = useAction<'too-many'>()

  const send = async () => {
    const outcome = await run(() => backend.account.sendCodeAgain(email))

    if (outcome.ok) onSent()
  }

  return (
    <div className="grid animate-enter gap-4.5">
      <StepHeading title={t('account.expiredCodeHeading')}>
        <Sentence
          text={t('account.askAnotherFor', { email })}
          part={email}
        />
      </StepHeading>

      <BusyButton
        type="button"
        isBusy={isBusy}
        busyLabel={t('account.sending')}
        onClick={() => void send()}
        className="button w-full button-light"
      >
        {t('account.receiveAnotherCode')}
      </BusyButton>

      {error === 'too-many' && (
        <Notice title={t('account.threeCodes')}>{t('account.checkSpam')}</Notice>
      )}

      <FailureNotice
        error={error}
        title={t('account.codeUnavailable')}
      />

      <Link
        to="/entrar"
        className="button w-full button-outline"
      >
        {t('account.alreadyConfirmed')}
      </Link>
    </div>
  )
}
