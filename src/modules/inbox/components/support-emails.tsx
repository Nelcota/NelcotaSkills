import { Link } from '@tanstack/react-router'

import { formatDay } from '#shared/format'
import { t } from '#shared/i18n'

import { describeTopic } from '../inbox.service'
import type { EmailProps } from '../inbox.types'
import { EmailFacts } from './email-facts'
import { EmailFrame } from './email-frame'
import { EmailBubble, EmailCommand } from './email-objects'
import { EmailActions, EmailNote, EmailText } from './email-parts'

export const HelpReceivedEmail = ({ mail: { reference, ticket } }: EmailProps) => {
  const number = { label: t('inbox.ticket'), value: reference ?? '' }

  if (ticket === null) {
    return (
      <EmailFrame title={t('inbox.helpTitle')}>
        <EmailFacts rows={[number]} />

        <EmailNote>{t('inbox.helpNote')}</EmailNote>
      </EmailFrame>
    )
  }

  return (
    <EmailFrame title={t('inbox.helpTitle')}>
      <EmailFacts
        rows={[
          number,
          { label: t('inbox.topic'), value: describeTopic(ticket.topic) },
          { label: t('inbox.answerBy'), value: formatDay(ticket.answerBy) },
        ]}
      />

      <EmailBubble>{ticket.message}</EmailBubble>

      <EmailNote>{t('inbox.helpNote')}</EmailNote>
    </EmailFrame>
  )
}

export const ConnectCommandEmail = () => {
  return (
    <EmailFrame title={t('inbox.connectTitle')}>
      <EmailText>{t('inbox.connectText')}</EmailText>

      <EmailCommand>{t('inbox.command')}</EmailCommand>

      <EmailActions>
        <Link
          to="/conectar"
          className="button button-ink"
        >
          {t('inbox.connectAction')}
        </Link>
      </EmailActions>
    </EmailFrame>
  )
}
