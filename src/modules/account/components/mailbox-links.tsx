import { t } from '#shared/i18n'

import { MAILBOXES } from '../account.service'

/** Shortcuts to the person's e-mail, in another tab so this page keeps waiting. */
export const MailboxLinks = () => {
  return (
    <div className="flex flex-wrap gap-3">
      {MAILBOXES.map(({ label, href }) => (
        <a
          key={label}
          href={href}
          target="_blank"
          rel="noopener"
          className="button flex-1 basis-38 whitespace-nowrap button-soft"
        >
          {t(label)}

          <span className="sr-only">{t('account.opensNewTab')}</span>
        </a>
      ))}
    </div>
  )
}
