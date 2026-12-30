import type { ReactNode } from 'react'

import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

import type { PasswordLink } from '../hooks/use-password-link'

type LinkAnswerProps = {
  link: PasswordLink
  /** What it says once the link is on its way. */
  text: ReactNode
}

/** Tells the person to look at their e-mail. It is there from the start, so it is read out. */
export const LinkAnswer = ({ link, text }: LinkAnswerProps) => {
  const isTooMany = link.error === 'too-many'

  return (
    <output className="block text-note">
      {link.isSent && (
        <span className="mt-3.5 flex gap-2.5">
          <Icon
            name="check"
            className="mt-0.5 size-4.5 shrink-0"
          />

          <span>{text}</span>
        </span>
      )}

      {isTooMany && (
        <span className="mt-3.5 block text-muted">{t('billing.tooManyLinks')}</span>
      )}
    </output>
  )
}
