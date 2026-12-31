import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import type { DemoMail } from '#shared/backend'
import { t } from '#shared/i18n'

import type { EmailProps } from '../inbox.types'
import { EmailFrame } from './email-frame'
import { EmailActions, EmailGap, EmailNote, EmailText, EmailWithAddress } from './email-parts'

type LinkEmailProps = {
  mail: DemoMail
  title: string
  text: ReactNode
  action: string
}

/** An e-mail whose button works once. After that it says so and the button goes away. */
const LinkEmail = ({ mail, title, text, action }: LinkEmailProps) => {
  if (mail.secret === null) {
    return (
      <EmailFrame title={title}>
        {text}

        <p className="mt-7 rounded-box bg-cream px-5 py-4 font-medium">{t('inbox.linkUsed')}</p>
      </EmailFrame>
    )
  }

  return (
    <EmailFrame title={title}>
      {text}

      <EmailActions>
        <Link
          to="/link"
          search={{ codigo: mail.secret }}
          className="button button-ink"
        >
          {action}
        </Link>
      </EmailActions>

      <EmailNote>
        <EmailGap
          message="inbox.linkNote"
          gap="deadline"
          what="inbox.defineDeadline"
        />
      </EmailNote>
    </EmailFrame>
  )
}

export const SignInLinkEmail = ({ mail }: EmailProps) => {
  return (
    <LinkEmail
      mail={mail}
      title={t('inbox.signInTitle')}
      text={<EmailText>{t('inbox.signInText')}</EmailText>}
      action={t('inbox.signInAction')}
    />
  )
}

export const NewPasswordEmail = ({ mail }: EmailProps) => {
  return (
    <LinkEmail
      mail={mail}
      title={t('inbox.passwordTitle')}
      text={<EmailText>{t('inbox.passwordText')}</EmailText>}
      action={t('inbox.passwordAction')}
    />
  )
}

export const NewAddressEmail = ({ mail }: EmailProps) => {
  return (
    <LinkEmail
      mail={mail}
      title={t('inbox.newEmailTitle')}
      text={
        <EmailWithAddress
          message="inbox.newEmailText"
          email={mail.to}
        />
      }
      action={t('inbox.confirmAction')}
    />
  )
}
