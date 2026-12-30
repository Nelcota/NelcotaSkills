import { Link } from '@tanstack/react-router'
import { useState } from 'react'

import { focusTitle } from '#shared/form'
import { t } from '#shared/i18n'

import { AskLink } from './ask-link'
import { LinkSent } from './link-sent'

/** The link was used or took too long. It does not say whose it was, so the address is asked for. */
export const ExpiredLink = () => {
  const [email, setEmail] = useState('')
  const [isSent, setIsSent] = useState(false)

  const show = (sent: boolean) => {
    setIsSent(sent)
    focusTitle()
  }

  if (isSent) {
    return (
      <LinkSent
        email={email.trim()}
        purpose="sign-in"
        onChangeEmail={() => show(false)}
      />
    )
  }

  return (
    <AskLink
      title={t('account.expiredLinkHeading')}
      text={t('account.expiredLinkText')}
      submitLabel={t('account.receiveAnotherLink')}
      purpose="sign-in"
      email={email}
      onChangeEmail={setEmail}
      onSent={() => show(true)}
    >
      <Link
        to="/entrar"
        className="button w-full button-outline"
      >
        {t('account.goToSignIn')}
      </Link>
    </AskLink>
  )
}
