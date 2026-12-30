import type { LocalMail } from '#shared/backend'
import { formatDay } from '#shared/format'
import { t } from '#shared/i18n'

type MailListProps = {
  mails: readonly Omit<LocalMail, 'kind'>[]
  openId: string
  onOpen: (id: string) => void
}

/** The messages, newest first. */
export const MailList = ({ mails, openId, onOpen }: MailListProps) => {
  return (
    <nav
      aria-label={t('inbox.messages')}
      className="tile p-2 lg:self-start"
    >
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
        {mails.map((mail) => (
          <li key={mail.id}>
            <button
              type="button"
              aria-current={mail.id === openId}
              onClick={() => onOpen(mail.id)}
              className="grid min-h-11 w-full grid-cols-[minmax(0,1fr)] gap-0.5 rounded-row px-3 py-2.5 text-left hover:bg-lift aria-current:bg-accent-tint"
            >
              <span className="font-medium">{mail.subject}</span>

              <span className="flex justify-between gap-3 text-note text-muted">
                <span className="truncate">{t('inbox.to', { email: mail.to })}</span>

                <span className="shrink-0">{formatDay(mail.sentOn, 'brief')}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  )
}
