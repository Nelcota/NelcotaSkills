import type { TranslationKey } from '#shared/i18n'
import { t } from '#shared/i18n'
import { Icon, useDownload } from '#shared/ui'

import type { ReceiptFile } from '../billing.types'

type DownloadButtonProps = {
  /** Built only when it is asked for. */
  getFile: () => ReceiptFile
  /** What a screen reader says, with an {action} at its start. */
  message: TranslationKey
  /** The day of the receipt, for the message. */
  day?: string
}

/** Saves a receipt or the contract as a page that opens in any browser. A phone shows only the icon. */
export const DownloadButton = ({ getFile, message, day = '' }: DownloadButtonProps) => {
  const { isDownloaded, download } = useDownload()

  const action = t(isDownloaded ? 'billing.downloaded' : 'billing.download')

  return (
    <button
      type="button"
      aria-label={t(message, { action, day })}
      onClick={() => download(getFile())}
      className="button button-small shrink-0 button-outline max-lg:w-11 max-lg:px-0"
    >
      <Icon
        name={isDownloaded ? 'check' : 'download'}
        className="size-5 shrink-0"
      />

      <span className="max-lg:hidden">{action}</span>
    </button>
  )
}
