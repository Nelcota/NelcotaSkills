import { t } from '#shared/i18n'

import { ERROR_PAGES } from './error-page-rewrite'
import { ErrorScreen } from './error-screen'

type OfflineProps = {
  /** The connection is back: the page says so instead of asking to check it. */
  isBack?: boolean
  onRetry?: () => void
}

/** Shown when a page cannot load because the person has no connection. The fault is nobody's. */
export const Offline = ({
  isBack = false,
  onRetry = () => window.location.reload(),
}: OfflineProps) => {
  return (
    <ErrorScreen
      id={ERROR_PAGES.offline.id}
      code={t(isBack ? 'errors.onlineCode' : 'errors.offlineCode')}
      label={t(isBack ? 'errors.connectionBack' : 'errors.connection')}
      title={t(isBack ? 'errors.online' : 'errors.offline')}
      hint={t(isBack ? 'errors.onlineHint' : 'errors.offlineHint')}
      isWaiting={!isBack}
    >
      <button
        type="button"
        onClick={onRetry}
        className="button button-light"
      >
        {t(isBack ? 'errors.goOn' : 'ui.retry')}
      </button>
    </ErrorScreen>
  )
}
