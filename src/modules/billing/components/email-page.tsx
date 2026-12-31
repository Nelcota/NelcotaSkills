import type { Account } from '#shared/backend'
import { t } from '#shared/i18n'
import { AccountPage } from '#shared/layout'

import { useChangeEmail } from '../hooks/use-change-email'
import { EmailForm } from './email-form'
import { EmailGoogle } from './email-google'
import { EmailSent } from './email-sent'
import { TaskBlock } from './task-block'

type EmailTaskProps = {
  account: Account
}

const EmailTask = ({ account }: EmailTaskProps) => {
  const { email, hasPassword } = account

  const form = useChangeEmail(email)

  if (!hasPassword) {
    return (
      <TaskBlock title={t('billing.emailTitle')}>
        <EmailGoogle current={email} />
      </TaskBlock>
    )
  }

  if (form.sentTo !== null) {
    return (
      <TaskBlock title={t('billing.emailSentTitle')}>
        <EmailSent
          current={email}
          next={form.sentTo}
          form={form}
        />
      </TaskBlock>
    )
  }

  return (
    <TaskBlock
      isWide
      title={t('billing.emailTitle')}
    >
      <EmailForm
        current={email}
        form={form}
      />
    </TaskBlock>
  )
}

export const EmailPage = () => {
  return <AccountPage isFull>{({ account }) => <EmailTask account={account} />}</AccountPage>
}
