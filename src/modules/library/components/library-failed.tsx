import { useRouter } from '@tanstack/react-router'

import { t } from '#shared/i18n'
import { AccountPage } from '#shared/layout'

/** The list of skills did not arrive. */
export const LibraryFailed = () => {
  const router = useRouter()

  return (
    <AccountPage>
      {() => (
        <div className="mx-auto mt-5 max-w-form panel px-5 py-6.5 text-center lg:p-8">
          <h1 className="text-task">{t('library.failedTitle')}</h1>

          <p className="mt-3 mb-6 text-muted">{t('library.failedText')}</p>

          <button
            type="button"
            onClick={() => void router.invalidate()}
            className="button w-full button-light"
          >
            {t('ui.retry')}
          </button>
        </div>
      )}
    </AccountPage>
  )
}
