import { useRouter } from '@tanstack/react-router'
import { useState } from 'react'

import { t } from '#shared/i18n'
import { useOnline } from '#shared/ui'

import { ContactLink } from './contact-link'
import { ERROR_PAGES } from './error-page-rewrite'
import { ErrorScreen } from './error-screen'
import { Offline } from './offline'

const reloadPage = () => {
  window.location.reload()
}

type ServerErrorProps = {
  /** What Retry does. The page Caddy sends for a 5xx answer loads the address again. */
  onRetry?: () => void
}

/** Shown when a page breaks: by Caddy for a 5xx answer and by the router when a page fails to render. */
export const ServerError = ({ onRetry = reloadPage }: ServerErrorProps) => {
  return (
    <ErrorScreen
      id={ERROR_PAGES.serverError.id}
      code={t('errors.serverErrorCode')}
      label={t('errors.code', { code: t('errors.serverErrorCode') })}
      title={t('errors.serverError')}
      hint={t('errors.serverErrorHint')}
    >
      <button
        type="button"
        onClick={onRetry}
        className="button button-light"
      >
        {t('ui.retry')}
      </button>

      <ContactLink />
    </ErrorScreen>
  )
}

/**
 * The router's error boundary. Retry runs the page's loaders again and clears the error in
 * place; if that fails too, the whole page loads again.
 */
export const RouteError = () => {
  const router = useRouter()
  const isOnline = useOnline()
  // What broke the page does not change when the connection comes back.
  const [wasOffline] = useState(() => typeof navigator !== 'undefined' && !navigator.onLine)

  const retry = () => {
    router.invalidate().catch(reloadPage)
  }

  if (wasOffline) {
    return (
      <Offline
        isBack={isOnline}
        onRetry={retry}
      />
    )
  }

  return <ServerError onRetry={retry} />
}
