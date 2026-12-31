import { t } from '#shared/i18n'
import { Icon, useCopy, useDownload } from '#shared/ui'

import { OpenBlock } from './open-block'

type RecoveryCodesProps = {
  codes: readonly string[]
  onDone: () => void
}

/** The way back in without the phone. They are shown once, so saving them comes first. */
export const RecoveryCodes = ({ codes, onDone }: RecoveryCodesProps) => {
  const { isDownloaded, download } = useDownload()
  const { isCopied, copy } = useCopy()

  const text = codes.join('\n')

  const save = () => download({ name: t('settings.recoveryFile'), type: 'text/plain', text })

  return (
    <OpenBlock label={t('settings.recoveryTitle')}>
      <div className="grid gap-5">
        <div>
          <h3 className="font-semibold">{t('settings.recoveryTitle')}</h3>

          <p className="mt-1 text-pretty text-muted">{t('settings.recoveryText')}</p>
        </div>

        <ul className="grid grid-cols-2 gap-x-6 gap-y-2 font-mono md:grid-cols-4">
          {codes.map((code) => (
            <li key={code}>{code}</li>
          ))}
        </ul>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={save}
            className="button button-small button-light"
          >
            <Icon
              name={isDownloaded ? 'check' : 'download'}
              className="size-5"
            />

            <span aria-live="polite">
              {t(isDownloaded ? 'settings.recoverySaved' : 'settings.recoverySave')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void copy(text)}
            className="button button-small button-outline"
          >
            <span aria-live="polite">{t(isCopied ? 'ui.copied' : 'ui.copy')}</span>
          </button>

          <button
            type="button"
            onClick={onDone}
            className="button button-small button-outline"
          >
            {t('settings.recoveryDone')}
          </button>
        </div>
      </div>
    </OpenBlock>
  )
}
