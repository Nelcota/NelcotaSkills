import type { CommonFailure } from '#shared/backend'
import { t } from '#shared/i18n'
import { Notice } from '#shared/ui'

type FailureNoticeProps = {
  error: string | null
  /** What could not be done, such as "Não deu para entrar agora". */
  title?: string
  /** What stays safe, such as "Nada foi cobrado.". */
  reassurance?: string
}

const isCommonFailure = (error: string | null): error is CommonFailure => {
  return error === 'offline' || error === 'unavailable'
}

/** Says why an action did not go through when it was not the person's mistake; else nothing. */
export const FailureNotice = ({
  error,
  title = t('ui.unavailableTitle'),
  reassurance,
}: FailureNoticeProps) => {
  if (!isCommonFailure(error)) return null

  const isOffline = error === 'offline'
  const hint = t(isOffline ? 'ui.offlineHint' : 'ui.unavailableHint')

  return (
    <Notice title={isOffline ? t('ui.offlineTitle') : title}>
      {reassurance === undefined ? hint : `${reassurance} ${hint}`}
    </Notice>
  )
}
