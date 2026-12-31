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
  /** The link confirms a new account: the password is the one of who reads its e-mail. */
  isNewAccount: boolean
  onSaved: () => void
  onExpired: () => void
}

const WORDS = {
  account: {
    heading: 'account.confirmHeading',
    text: 'account.confirmPasswordFor',
    field: 'account.password',
    action: 'account.confirm',
    unavailable: 'account.confirmAccountUnavailable',
    autoComplete: 'current-password',
  },
  password: {
    heading: 'account.newPasswordHeading',
    text: 'account.newPasswordFor',
    field: 'account.newPassword',
    action: 'account.saveAndEnter',
    unavailable: 'account.savePasswordUnavailable',
    autoComplete: 'new-password',
  },
} as const

/** What the links of a new account and of "Esqueci a senha" open: a password, and the person is in. */
export const NewPassword = ({ token, email, isNewAccount, ...steps }: NewPasswordProps) => {
  const form = useNewPassword(token, steps)

  const words = WORDS[isNewAccount ? 'account' : 'password']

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
      <StepHeading title={t(words.heading)}>
        <Sentence
          text={t(words.text, { email })}
          part={email}
        />
      </StepHeading>

      <PasswordField
        id="senha"
        label={t(words.field)}
        autoComplete={words.autoComplete}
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
        {t(words.action)}
      </BusyButton>

      <FailureNotice
        error={error}
        title={t(words.unavailable)}
      />
    </form>
  )
}
