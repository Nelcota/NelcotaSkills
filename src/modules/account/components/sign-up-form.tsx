import { Link } from '@tanstack/react-router'

import { FailureNotice } from '#shared/form'
import { t } from '#shared/i18n'
import { BusyButton, type FieldProblem, PasswordField } from '#shared/ui'

import type { CredentialFields } from '../hooks/use-credentials'
import { useSignUp } from '../hooks/use-sign-up'
import { EmailField } from './email-field'
import { GoogleDoor } from './google-door'
import { PasswordRule } from './password-rule'
import { StepHeading } from './step-heading'

type SignUpFormProps = {
  fields: CredentialFields
  onSent: () => void
  onGoogle: () => void
}

/** What the answer says about the address, when it is about it. */
const describeAnswer = (error: string | null): FieldProblem | null => {
  if (error === 'google-account') {
    return { problem: t('account.googleAccount'), fix: t('account.googleAccountFix') }
  }

  if (error !== 'email-taken') return null

  const door = (
    <Link
      to="/entrar"
      className="font-semibold text-error text-link"
    >
      {t('account.signIn')}
    </Link>
  )

  return { problem: t('account.emailTaken'), fix: door }
}

const SignInInstead = () => {
  return (
    <p className="text-center">
      {t('account.haveAccount')}{' '}
      <Link
        to="/entrar"
        className="text-link"
      >
        {t('account.signIn')}
      </Link>
    </p>
  )
}

/** The first step: an e-mail and a password, or Google. */
export const SignUpForm = ({ fields, onSent, onGoogle }: SignUpFormProps) => {
  const { isBusy, error, submit, clearError } = useSignUp(fields, onSent)

  const { typed, problems } = fields
  const answer = describeAnswer(error)

  return (
    <form
      noValidate
      onSubmit={(event) => void submit(event)}
      className="grid gap-4.5"
    >
      <StepHeading title={t('account.signUpHeading')} />

      <EmailField
        id="email"
        value={typed.email}
        error={problems.email ?? answer}
        onChange={(value) => {
          clearError()
          fields.changeEmail(value)
        }}
      />

      <PasswordField
        id="senha"
        label={t('account.password')}
        autoComplete="new-password"
        value={typed.password}
        onChange={fields.changePassword}
        error={problems.password}
        hint={<PasswordRule password={typed.password} />}
      />

      <BusyButton
        isBusy={isBusy}
        busyLabel={t('account.sending')}
        className="button w-full button-light"
      >
        {t(error === null || answer !== null ? 'account.create' : 'ui.retry')}
      </BusyButton>

      <FailureNotice
        error={error}
        title={t('account.createUnavailable')}
      />

      <GoogleDoor onStart={onGoogle} />

      <SignInInstead />
    </form>
  )
}
