import { Link } from '@tanstack/react-router'
import { useState } from 'react'

import { FailureNotice } from '#shared/form'
import { t } from '#shared/i18n'
import { RichText } from '#shared/ui'

import type { ChangeEmail } from '../hooks/use-change-email'

type EmailSentProps = {
  current: string
  next: string
  form: ChangeEmail
}

const strong = (text: string) => (
  <strong className="font-semibold wrap-anywhere text-text">{text}</strong>
)

const SendAgain = ({ form }: Pick<EmailSentProps, 'form'>) => {
  const [isSentAgain, setIsSentAgain] = useState(false)

  const sendAgain = async () => {
    const outcome = await form.sendAgain()

    if (outcome.ok) setIsSentAgain(true)
  }

  return (
    <p className="text-muted">
      {t('billing.notArrived')}{' '}
      {isSentAgain ? (
        <output className="text-text">{t('billing.sentAgain')}</output>
      ) : (
        <button
          type="button"
          aria-disabled={form.isBusy}
          onClick={() => void sendAgain()}
          className="-my-2.5 min-h-11 text-text text-link"
        >
          {t(form.isBusy ? 'ui.sending' : 'billing.sendAgain')}
        </button>
      )}
    </p>
  )
}

/** The link went to the new address, and nothing changes until it is opened. */
export const EmailSent = ({ current, next, form }: EmailSentProps) => {
  return (
    <div className="grid animate-enter gap-5.5">
      <p className="text-muted">
        <RichText
          message="billing.emailSent"
          parts={{ next: strong(next), email: strong(current) }}
        />
      </p>

      <div className="flex gap-3 max-md:flex-col-reverse md:*:flex-1">
        <button
          type="button"
          onClick={form.correct}
          className="button button-outline"
        >
          {t('billing.fixEmail')}
        </button>

        <Link
          to="/caixa-de-entrada"
          className="button button-light"
        >
          {t('billing.openEmail')}
        </Link>
      </div>

      <SendAgain form={form} />

      <FailureNotice
        error={form.error}
        title={t('billing.linkFailed')}
      />
    </div>
  )
}
