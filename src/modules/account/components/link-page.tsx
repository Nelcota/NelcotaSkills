import { Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'

import { FailureNotice, focusTitle } from '#shared/form'
import { t } from '#shared/i18n'
import { BlockPage } from '#shared/layout'
import { Sentence, Spinner } from '#shared/ui'

import { useEmailLink } from '../hooks/use-email-link'
import { AccountCreated } from './account-created'
import { ExpiredLink } from './expired-link'
import { LegalLinks } from './legal-links'
import { NewPassword } from './new-password'
import { SecondStep } from './second-step'
import { StepHeading } from './step-heading'

type LinkPageProps = {
  token: string
}

type OpeningProps = {
  error: string | null
  onRetry: () => void
}

const Opening = ({ error, onRetry }: OpeningProps) => {
  return (
    <div className="grid gap-4.5">
      <StepHeading title={t('account.openLinkHeading')} />

      {error === null ? (
        <output className="flex items-center justify-center gap-3 text-muted">
          <Spinner />

          {t('app.loading')}
        </output>
      ) : (
        <>
          <FailureNotice
            error={error}
            title={t('account.openLinkUnavailable')}
          />

          <button
            type="button"
            onClick={onRetry}
            className="button w-full button-light"
          >
            {t('ui.retry')}
          </button>
        </>
      )}
    </div>
  )
}

const EmailChanged = ({ email }: { email: string }) => {
  return (
    <div className="grid animate-enter gap-4.5">
      <StepHeading title={t('account.emailChangedHeading')}>
        <Sentence
          text={t('account.emailChangedText', { email })}
          part={email}
        />
      </StepHeading>

      <Link
        to="/assinatura"
        className="button w-full button-light"
      >
        {t('account.seeSubscription')}
      </Link>
    </div>
  )
}

const Landing = ({ token }: LinkPageProps) => {
  const { answer, error, needsCode, retry, openWithCode } = useEmailLink(token)
  const navigate = useNavigate()
  const [isExpired, setIsExpired] = useState(false)

  if (isExpired || error === 'expired-link') return <ExpiredLink />

  if (answer === null && needsCode) {
    return (
      <SecondStep
        onCode={openWithCode}
        onBack={() => void navigate({ to: '/entrar' })}
      />
    )
  }

  if (answer === null) {
    return (
      <Opening
        error={error}
        onRetry={() => void retry()}
      />
    )
  }

  if (answer.purpose === 'confirm-account') return <AccountCreated />

  if (answer.purpose === 'new-email') return <EmailChanged email={answer.email} />

  return (
    <NewPassword
      token={token}
      email={answer.email}
      onExpired={() => {
        setIsExpired(true)
        focusTitle()
      }}
    />
  )
}

/** What the links of the e-mails open. */
export const LinkPage = ({ token }: LinkPageProps) => {
  return (
    <BlockPage footer={<LegalLinks />}>
      <Landing
        key={token}
        token={token}
      />
    </BlockPage>
  )
}
