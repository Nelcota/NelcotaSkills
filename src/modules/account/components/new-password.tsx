import { FailureNotice } from '#shared/form'
import { t } from '#shared/i18n'
import { BusyButton, PasswordField, Sentence } from '#shared/ui'

import { useNewPassword } from '../hooks/use-new-password'
import { PasswordRule } from './password-rule'
import { SecondStep } from './second-step'
import { StepHeading } from './step-heading'

type NewPasswordProps = {
  token: string
  email: string
  onExpired: () => void
}

/** What the link of "Esqueci a senha" opens: a new password, and the person is in. */
export const NewPassword = ({ token, email, onExpired }: NewPasswordProps) => {
  const form = useNewPassword(token, onExpired)

  const { password, problem, isBusy, error, change, submit } = form

  if (form.needsCode) {
    return (
      <SecondStep
        onCode={form.saveWithCode}
        onBack={form.back}
      />
    )
  }

  return (
    <form
      noValidate
      onSubmit={(event) => void submit(event)}
      className="grid animate-enter gap-4.5"
    >
      <StepHeading title={t('account.newPasswordHeading')}>
        <Sentence
          text={t('account.newPasswordFor', { email })}
          part={email}
        />
      </StepHeading>

      <PasswordField
        id="senha"
        label={t('account.newPassword')}
        autoComplete="new-password"
        value={password}
        onChange={change}
        error={problem}
        hint={<PasswordRule password={password} />}
      />

      <BusyButton
        isBusy={isBusy}
        busyLabel={t('account.saving')}
        className="button w-full button-light"
      >
        {t('account.saveAndEnter')}
      </BusyButton>

      <FailureNotice
        error={error}
        title={t('account.savePasswordUnavailable')}
      />
    </form>
  )
}
