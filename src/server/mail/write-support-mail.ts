import type { HelpTicket, HelpTopic } from '#contract'
import { formatDay } from '#shared/format'
import { t } from '#shared/i18n'

import type { Mail } from './mail-types.ts'

const TOPICS = {
  billing: 'inbox.topicBilling',
  access: 'inbox.topicAccess',
  skill: 'inbox.topicSkill',
  refund: 'inbox.topicRefund',
  other: 'inbox.topicOther',
} as const satisfies Record<HelpTopic, string>

type Help = { ticket: HelpTicket; message: string }

export const writeHelpMail = ({ ticket, message }: Help): Mail => ({
  subject: t('inbox.helpTitle'),
  title: t('inbox.helpTitle'),
  blocks: [
    {
      type: 'facts',
      rows: [
        { label: t('inbox.ticket'), value: ticket.id },
        { label: t('inbox.topic'), value: t(TOPICS[ticket.topic]) },
        { label: t('inbox.answerBy'), value: formatDay(ticket.answerBy) },
      ],
    },
    { type: 'bubble', text: message },
    { type: 'note', text: t('inbox.helpNote') },
  ],
})

export const writeCommandMail = (): Mail => ({
  subject: t('inbox.connectSubject'),
  title: t('inbox.connectTitle'),
  blocks: [
    { type: 'text', text: t('inbox.connectText') },
    { type: 'command', text: t('inbox.command') },
    { type: 'actions', main: { label: t('inbox.connectAction'), path: '/conectar' } },
  ],
})
