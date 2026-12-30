import { useRef, useState } from 'react'

import { isDemo, useIsReady, useSession } from '#shared/backend'
import { t } from '#shared/i18n'
import { LitTop, VisitorHeader } from '#shared/layout'

import { useInbox } from '../hooks/use-inbox'
import { subjectOf } from '../inbox.service'
import { EmptyInbox, WaitingInbox } from './empty-inbox'
import { LocalInbox } from './local-inbox'
import { MailList } from './mail-list'
import { OpenMail } from './open-mail'

/** The newest message is open until another one is chosen. */
const Inbox = () => {
  const isReady = useIsReady()
  const session = useSession()
  const mails = useInbox()
  const title = useRef<HTMLHeadingElement>(null)
  const [chosenId, setChosenId] = useState<string | null>(null)

  const open = mails.find(({ id }) => id === chosenId) ?? mails[0]

  if (!isReady) return <WaitingInbox />

  if (open === undefined) return <EmptyInbox />

  const choose = (id: string) => {
    setChosenId(id)
    // On a phone the message is below the list: the focus takes the person there.
    title.current?.focus()
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-8">
      <MailList
        mails={mails.map((mail) => ({ ...mail, subject: subjectOf(mail, session) }))}
        openId={open.id}
        onOpen={choose}
      />

      <OpenMail
        mail={open}
        session={session}
        titleRef={title}
      />
    </div>
  )
}

/** Stands in for the person's e-mail where no message is really sent. */
export const InboxPage = () => {
  return (
    <div className="relative isolate">
      <LitTop />

      <VisitorHeader />

      <main
        id="content"
        className="page pt-14 pb-24 lg:pt-20 lg:pb-32"
      >
        <header className="mb-10 text-center lg:mb-14">
          <h1 className="text-hero text-balance">{t('inbox.title')}</h1>

          <p className="mx-auto mt-5 max-w-form-wide text-lead text-balance text-info">
            {t(isDemo ? 'inbox.demo' : 'inbox.local')}
          </p>
        </header>

        {isDemo ? <Inbox /> : <LocalInbox />}
      </main>
    </div>
  )
}
