import type { Ref } from 'react'

import { formatDay } from '#shared/format'
import { t } from '#shared/i18n'
import { Logo, ToDefine } from '#shared/ui'

import { subjectOf } from '../inbox.service'
import type { EmailProps } from '../inbox.types'
import { EmailBody } from './email-body'

type OpenMailProps = EmailProps & {
  titleRef: Ref<HTMLHeadingElement>
}

/** The message that is open: subject, sender and date, then the e-mail itself. */
export const OpenMail = ({ mail, session, titleRef }: OpenMailProps) => {
  return (
    <section className="overflow-hidden rounded-panel bg-cream text-ink lg:self-start">
      <header className="border-b border-paper-edge bg-white px-5 py-4.5 md:px-8 md:py-6">
        <h2
          ref={titleRef}
          tabIndex={-1}
          data-landing=""
          className="mb-4 text-subheading"
        >
          {subjectOf(mail, session)}
        </h2>

        <div className="flex flex-wrap items-start gap-x-3.5 gap-y-2 text-note text-paper-muted">
          <span className="grid size-11 shrink-0 place-items-center rounded-pill bg-ink text-light">
            <Logo className="size-5.5" />
          </span>

          <div className="min-w-0 flex-1 basis-40 wrap-anywhere">
            <b className="block font-semibold text-ink">{t('app.name')}</b>

            {t('inbox.to', { email: mail.to })}
          </div>

          {mail.kind === 'renewal-notice' ? (
            <ToDefine
              what="inbox.defineDaysBefore"
              isPaper
            />
          ) : (
            <time dateTime={mail.sentOn}>{formatDay(mail.sentOn, 'brief')}</time>
          )}
        </div>
      </header>

      <EmailBody
        mail={mail}
        session={session}
      />
    </section>
  )
}
