import { Link } from '@tanstack/react-router'

import { t } from '#shared/i18n'

import type { LinkPurpose } from '../account.types'
import type { CredentialFields } from '../hooks/use-credentials'
import { useSignIn } from '../hooks/use-sign-in'
import { EmailField } from './email-field'
import { GoogleDoor } from './google-door'
import { LockedOut } from './locked-out'
import { PasswordDoor } from './password-door'
import { StepHeading } from './step-heading'

type SignInFormProps = {
  fields: CredentialFields
  onAskLink: (purpose: LinkPurpose) => void
  onLinkSent: () => void
  /** The password is right, and the account asks for a code too. */
  onNeedsCode: () => void
}

const describeAnswer = (error: string | null) => {
  if (error !== 'google-account') return null

  return { problem: t('account.googleAccount'), fix: t('account.googleAccountFix') }
}

const SignUpInstead = () => {
  return (
    <p className="text-center">
      {t('account.noAccount')}{' '}
      <Link
        to="/criar-conta"
        className="text-link"
      >
        {t('account.create')}
      </Link>
    </p>
  )
}

/** E-mail and password, a link by e-mail or Google. Who gets in is sent away by the page. */
export const SignInForm = ({ fields, onAskLink, onLinkSent, onNeedsCode }: SignInFormProps) => {
  const { isBusy, error, isLocked, link, clear, submit } = useSignIn(fields, {
    onLinkSent,
    onNeedsCode,
  })

  return (
    <form
      noValidate
      onSubmit={(event) => void submit(event)}
      className="grid gap-4.5"
    >
      <StepHeading title={t('account.signInHeading')} />

      <EmailField
        id="email"
        value={fields.typed.email}
        error={fields.problems.email ?? link.problem ?? describeAnswer(error)}
        isWrong={error === 'wrong-credentials'}
        onChange={(value) => {
          clear()
          fields.changeEmail(value)
        }}
      />

      {isLocked ? (
        <LockedOut
          isBusy={link.isBusy}
          error={link.error}
        />
      ) : (
        <PasswordDoor
          fields={fields}
          error={error}
          isBusy={isBusy}
          onType={clear}
          onAskLink={onAskLink}
        />
      )}

      <GoogleDoor />

      <SignUpInstead />
    </form>
  )
}
