import { Link } from '@tanstack/react-router'

import { t } from '#shared/i18n'
import { Icon, Sentence } from '#shared/ui'

/** Under the button that pays: the connection and the terms it accepts. */
export const SecureNote = () => {
  const terms = t('checkout.terms')

  return (
    <p className="flex gap-2.5 text-note text-muted">
      <Icon
        name="lock"
        className="mt-0.5 size-4.5 shrink-0"
      />

      <span>
        <Sentence
          text={t('checkout.secure', { terms })}
          part={terms}
        >
          <Link
            to="/termos"
            target="_blank"
            className="text-text text-link"
          >
            {terms}
          </Link>
        </Sentence>
      </span>
    </p>
  )
}
