import { Link } from '@tanstack/react-router'

import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

import { ERROR_PAGES } from './error-page-rewrite'
import { ErrorScreen } from './error-screen'
import { sectionLink } from './section-link'

/** Shown for any unknown address: what happened, and two ways back. */
export const NotFound = () => {
  return (
    <ErrorScreen
      id={ERROR_PAGES.notFound.id}
      code={t('errors.notFoundCode')}
      title={t('errors.notFound')}
      hint={t('errors.notFoundHint')}
    >
      <Link
        {...sectionLink('skills')}
        className="button press button-primary"
      >
        {t('errors.backHome')}
      </Link>

      <Link
        {...sectionLink('como-usar')}
        className="button press button-quiet"
      >
        {t('errors.howTo')}

        <Icon
          name="external"
          className="size-4"
        />
      </Link>
    </ErrorScreen>
  )
}
