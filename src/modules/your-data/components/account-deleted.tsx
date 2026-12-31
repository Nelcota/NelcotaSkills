import { Link } from '@tanstack/react-router'
import { useEffect } from 'react'

import { focusTitle } from '#shared/form'
import { t } from '#shared/i18n'
import { BlockPage } from '#shared/layout'
import { Sentence } from '#shared/ui'

type AccountDeletedProps = {
  email: string
}

/** The account is gone, and with it the header of the customer's area. */
export const AccountDeleted = ({ email }: AccountDeletedProps) => {
  useEffect(focusTitle, [])

  return (
    <BlockPage>
      <div className="text-center">
        <h1 className="text-block">{t('yourData.doneTitle')}</h1>

        <p className="mt-3 mb-6 text-muted">
          <Sentence
            text={t('yourData.doneText', { email })}
            part={email}
          />
        </p>

        <Link
          to="/"
          className="button w-full button-light"
        >
          {t('yourData.home')}
        </Link>
      </div>
    </BlockPage>
  )
}
