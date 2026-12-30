import type { ComponentType } from 'react'

import type { DemoMail } from '#shared/backend'

import type { EmailProps } from '../inbox.types'
import { AccountDeletedEmail, AddressChangedEmail, ConfirmAccountEmail } from './account-emails'
import { RefundEmail, SubscriptionCanceledEmail, SubscriptionEndedEmail } from './ending-emails'
import { NewAddressEmail, NewPasswordEmail, SignInLinkEmail } from './link-emails'
import { SecurityEmail, SkillNewsEmail } from './new-emails'
import { PaymentFailedEmail, ReceiptEmail, RenewalEmail } from './payment-emails'
import { ConnectCommandEmail, HelpReceivedEmail } from './support-emails'

const EMAILS: Record<DemoMail['kind'], ComponentType<EmailProps>> = {
  'confirm-account': ConfirmAccountEmail,
  'sign-in-link': SignInLinkEmail,
  'new-password-link': NewPasswordEmail,
  'new-email-link': NewAddressEmail,
  'email-changed': AddressChangedEmail,
  receipt: ReceiptEmail,
  'renewal-notice': RenewalEmail,
  'payment-failed': PaymentFailedEmail,
  'subscription-ended': SubscriptionEndedEmail,
  'subscription-canceled': SubscriptionCanceledEmail,
  refund: RefundEmail,
  'help-received': HelpReceivedEmail,
  'connect-command': ConnectCommandEmail,
  'account-deleted': AccountDeletedEmail,
  'security-change': SecurityEmail,
  'skill-news': SkillNewsEmail,
}

/** The e-mail of each kind of message, as the person would get it. */
export const EmailBody = ({ mail, session }: EmailProps) => {
  const Email = EMAILS[mail.kind]

  return (
    <Email
      mail={mail}
      session={session}
    />
  )
}
