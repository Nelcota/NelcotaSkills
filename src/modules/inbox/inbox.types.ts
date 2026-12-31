import type { DemoMail, Session } from '#shared/backend'

/** What every e-mail is written from: the message sent and what the account holds. */
export type EmailProps = {
  mail: DemoMail
  /** Null for who signed out, or has no account any more. */
  session: Session | null
}
