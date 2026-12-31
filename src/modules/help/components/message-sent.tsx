import { Link } from '@tanstack/react-router'

import type { HelpTicket } from '#shared/backend'
import { formatDay } from '#shared/format'
import { t } from '#shared/i18n'
import { Logo } from '#shared/ui'

import { labelOfTopic } from '../help.service'

type SlipProps = {
  ticket: HelpTicket
}

/** The proof of the message, printed: its number, until when the answer comes and where. */
const Slip = ({ ticket }: SlipProps) => {
  const rows = [
    { label: t('help.ticketTopic'), value: labelOfTopic(ticket.topic) },
    { label: t('help.ticketAnswerBy'), value: formatDay(ticket.answerBy) },
    { label: t('help.ticketEmail'), value: ticket.email },
  ]

  return (
    <div className="mx-auto max-w-form">
      <div
        aria-hidden="true"
        className="printer-slot"
      />

      <div className="-mt-1.5 overflow-hidden px-5">
        <dl className="printed-slip bg-paper px-6 pt-8 pb-12 text-ink md:px-8">
          <Logo className="mx-auto size-9" />

          <div className="mt-5 mb-6 text-center">
            <dt className="text-note text-paper-muted">{t('help.ticketNumber')}</dt>

            <dd className="mt-1 font-mono text-task">{ticket.id}</dd>
          </div>

          {rows.map((row) => (
            <div
              key={row.label}
              className="flex justify-between gap-4 border-t border-dashed border-paper-edge py-3.5"
            >
              <dt className="shrink-0 text-paper-muted">{row.label}</dt>

              <dd className="min-w-0 text-right font-medium wrap-break-word tabular-nums">
                {row.value}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  )
}

type MessageSentProps = SlipProps & {
  isCustomer: boolean
  onAnother: () => void
}

/** The message arrived: its slip, and where to go from here. */
export const MessageSent = ({ ticket, isCustomer, onAnother }: MessageSentProps) => {
  return (
    <div className="text-center">
      <Slip ticket={ticket} />

      <p className="mx-auto mt-8 max-w-form text-pretty text-muted">{t('help.copySent')}</p>

      <div className="mt-7 flex justify-center gap-3 max-md:flex-col">
        <Link
          to={isCustomer ? '/minhas-skills' : '/'}
          className="button px-8 button-light"
        >
          {t('ui.back')}
        </Link>

        <button
          type="button"
          onClick={onAnother}
          className="button px-8 button-outline"
        >
          {t('help.another')}
        </button>
      </div>
    </div>
  )
}
