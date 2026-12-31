import { randomUUID } from 'node:crypto'

import type { MailKind } from '#contract'
import { readConfig } from '#server/config'
import { openDatabase, tables } from '#server/database'

import type { Mail } from './mail-types.ts'
import { renderMail } from './render-mail.ts'

type Sending = {
  kind: MailKind
  to: string
  mail: Mail
}

/**
 * Sends a message. On a developer's computer it goes to the inbox of the site itself, and never
 * leaves. The company that will deliver them for real comes in here.
 */
export const sendMail = async ({ kind, to, mail }: Sending) => {
  const { IS_LOCAL, SITE_URL } = readConfig()

  if (!IS_LOCAL) throw new Error('No company delivers the e-mails yet.')

  await openDatabase()
    .insert(tables.localMail)
    .values({
      id: randomUUID(),
      sentTo: to,
      kind,
      subject: mail.subject,
      html: renderMail(mail, SITE_URL),
    })
}
