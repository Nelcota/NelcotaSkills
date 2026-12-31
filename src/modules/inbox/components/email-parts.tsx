import type { ReactNode } from 'react'

import type { TranslationKey } from '#shared/i18n'
import { RichText, ToDefine } from '#shared/ui'

type EmailTextProps = {
  children: ReactNode
}

/** The sentence under the title. */
export const EmailText = ({ children }: EmailTextProps) => {
  return <p className="text-lead text-pretty text-paper-muted">{children}</p>
}

/** The small print after the buttons. */
export const EmailNote = ({ children }: EmailTextProps) => {
  return <p className="mt-6 text-note text-pretty text-paper-muted">{children}</p>
}

/** The amount paid, charged or given back. */
export const EmailAmount = ({ children }: EmailTextProps) => {
  return <p className="text-page tabular-nums">{children}</p>
}

/** One or two buttons, side by side when there is room. */
export const EmailActions = ({ children }: EmailTextProps) => {
  return <div className="mt-8 flex flex-col gap-3">{children}</div>
}

type EmailWithAddressProps = {
  message: TranslationKey
  email: string
}

/** A sentence with an address in bold. */
export const EmailWithAddress = ({ message, email }: EmailWithAddressProps) => {
  return (
    <EmailText>
      <RichText
        message={message}
        parts={{ email: <b className="font-semibold wrap-anywhere text-ink">{email}</b> }}
      />
    </EmailText>
  )
}

type EmailGapProps = {
  message: TranslationKey
  /** The name of the gap in the message, and what goes there. */
  gap: string
  what: TranslationKey
}

/** A sentence with something the company still has to decide. */
export const EmailGap = ({ message, gap, what }: EmailGapProps) => {
  return (
    <RichText
      message={message}
      parts={{
        [gap]: (
          <ToDefine
            what={what}
            isPaper
          />
        ),
      }}
    />
  )
}
