import { backend } from '#shared/backend'
import { FailureNotice } from '#shared/form'
import { t } from '#shared/i18n'
import { BusyButton, CodeField, Sentence } from '#shared/ui'

import { useCode } from '../hooks/use-code'
import { MailboxLinks } from './mailbox-links'
import { SendAgain } from './send-again'
import { StepHeading } from './step-heading'

type ConfirmEmailProps = {
  email: string
  onExpired: () => void
  onChangeEmail: () => void
}

const CodeForm = ({ email, onExpired }: Omit<ConfirmEmailProps, 'onChangeEmail'>) => {
  const { code, problem, isBusy, error, change, submit } = useCode(email, onExpired)

  return (
    <form
      noValidate
      onSubmit={(event) => void submit(event)}
      className="grid gap-6"
    >
      <CodeField
        id="codigo"
        label={t('account.code')}
        value={code}
        onChange={change}
        error={problem}
      />

      <BusyButton
        isBusy={isBusy}
        busyLabel={t('account.confirming')}
        className="button w-full button-light"
      >
        {t('account.confirm')}
      </BusyButton>

      <FailureNotice
        error={error}
        title={t('account.confirmUnavailable')}
      />
    </form>
  )
}

/** The second step: the six digits that arrived by e-mail. Once they are right, the session starts. */
export const ConfirmEmail = ({ email, onExpired, onChangeEmail }: ConfirmEmailProps) => {
  return (
    <div className="grid animate-enter gap-4.5">
      <StepHeading title={t('account.confirmHeading')}>
        <Sentence
          text={t('account.codeSentTo', { email })}
          part={email}
        />
      </StepHeading>

      <CodeForm
        email={email}
        onExpired={onExpired}
      />

      <MailboxLinks />

      <SendAgain
        onSend={() => backend.account.sendCodeAgain(email)}
        limitTitle={t('account.threeCodes')}
        unavailableTitle={t('account.codeUnavailable')}
        onChangeEmail={onChangeEmail}
      />
    </div>
  )
}
