import { Link } from '@tanstack/react-router'

import { t } from '#shared/i18n'
import { Sentence } from '#shared/ui'

/** What creating an account accepts, under the form. */
export const Consent = () => {
  const terms = t('account.terms')
  const privacy = t('account.privacy')

  return (
    <p>
      <Sentence
        text={t('account.consentStart', { terms })}
        part={terms}
      >
        <Link
          to="/termos"
          className="text-text text-link"
        >
          {terms}
        </Link>
      </Sentence>{' '}
      <Sentence
        text={t('account.consentEnd', { privacy })}
        part={privacy}
      >
        <Link
          to="/privacidade"
          className="text-text text-link"
        >
          {privacy}
        </Link>
      </Sentence>
    </p>
  )
}
