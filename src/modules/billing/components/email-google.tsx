import { useNavigate } from '@tanstack/react-router'
import type { SyntheticEvent } from 'react'

import { FailureNotice } from '#shared/form'
import { t } from '#shared/i18n'
import { Sentence } from '#shared/ui'

import { usePasswordLink } from '../hooks/use-password-link'
import { LinkAnswer } from './link-answer'
import { TaskButtons } from './task-buttons'

type EmailGoogleProps = {
  current: string
}

/** Who signs in with Google needs a password before leaving that address. */
export const EmailGoogle = ({ current }: EmailGoogleProps) => {
  const link = usePasswordLink(current)
  const navigate = useNavigate()

  const submit = (event: SyntheticEvent) => {
    event.preventDefault()
    link.send()
  }

  return (
    <form
      onSubmit={submit}
      className="grid gap-5.5"
    >
      <p className="text-muted">
        <Sentence
          text={t('billing.googleText', { email: current })}
          part={current}
        />
      </p>

      <LinkAnswer
        link={link}
        text={
          <Sentence
            text={t('billing.googleSent', { email: current })}
            part={current}
          />
        }
      />

      <FailureNotice
        error={link.error}
        title={t('billing.linkFailed')}
      />

      {!link.isSent && (
        <TaskButtons
          back={{
            label: t('billing.back'),
            onBack: () => void navigate({ to: '/assinatura' }),
          }}
          isBusy={link.isBusy}
          busyLabel={t('billing.sending')}
        >
          {t('billing.createPassword')}
        </TaskButtons>
      )}
    </form>
  )
}
