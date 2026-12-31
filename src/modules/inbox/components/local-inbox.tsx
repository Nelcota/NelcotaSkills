import { useState } from 'react'

import type { LocalMail } from '#shared/backend'
import { t } from '#shared/i18n'

import { useLocalInbox } from '../hooks/use-local-inbox'
import { EmptyInbox, WaitingInbox } from './empty-inbox'
import { LocalClock } from './local-clock'
import { MailList } from './mail-list'

type LocalMailViewProps = {
  mail: LocalMail
}

/** The real message, as a mail reader would show it, in a page of its own. */
const LocalMailView = ({ mail }: LocalMailViewProps) => {
  const address = `/correio/${mail.id}`

  return (
    <section className="grid gap-3">
      <iframe
        key={mail.id}
        src={address}
        title={t('mail.frame', { subject: mail.subject })}
        // No scripts run in it. The same origin is only for its pictures.
        sandbox="allow-same-origin allow-top-navigation-by-user-activation"
        className="h-208 w-full rounded-panel bg-cream"
      />

      <a
        href={address}
        target="_blank"
        rel="noreferrer"
        className="button button-small justify-self-start button-outline"
      >
        {t('mail.openReal')}
      </a>
    </section>
  )
}

/** The inbox of a developer's computer: what the server would have sent, newest first. */
export const LocalInbox = () => {
  const inbox = useLocalInbox()
  const [chosenId, setChosenId] = useState<string | null>(null)

  if (inbox === null) return <WaitingInbox />

  const { mails, today } = inbox
  const open = mails.find(({ id }) => id === chosenId) ?? mails[0]

  return (
    <>
      <LocalClock today={today} />

      {open === undefined ? (
        <EmptyInbox />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-8">
          <MailList
            mails={mails}
            openId={open.id}
            onOpen={setChosenId}
          />

          <LocalMailView mail={open} />
        </div>
      )}
    </>
  )
}
