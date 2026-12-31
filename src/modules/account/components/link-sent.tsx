import { backend } from '#shared/backend'
import { t } from '#shared/i18n'
import { Sentence } from '#shared/ui'

import type { LinkPurpose } from '../account.types'
import { MailboxLinks } from './mailbox-links'
import { SendAgain } from './send-again'
import { StepHeading } from './step-heading'

type LinkSentProps = {
  email: string
  purpose: LinkPurpose
  onChangeEmail: () => void
}

/** The link is on its way. Says the same for an address with no account, so it tells nobody. */
export const LinkSent = ({ email, purpose, onChangeEmail }: LinkSentProps) => {
  return (
    <div className="grid animate-enter gap-4.5">
      <StepHeading title={t('account.checkEmailHeading')}>
        <Sentence
          text={t('account.linkSentTo', { email })}
          part={email}
        />
      </StepHeading>

      <MailboxLinks />

      <SendAgain
        onSend={() => backend.account.sendEmailLink({ email, purpose })}
        limitTitle={t('account.threeLinks')}
        unavailableTitle={t('account.linkUnavailable')}
        onChangeEmail={onChangeEmail}
      />
    </div>
  )
}
