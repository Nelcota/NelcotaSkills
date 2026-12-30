import type { Account, Receipt } from '#shared/backend'
import type { Period } from '#shared/calendar'
import { t } from '#shared/i18n'
import { Icon, useDownload } from '#shared/ui'

import type { ReceiptFile } from '../billing.types'
import { receiptsFile } from '../files.service'
import { receiptsTable } from '../receipts-table.service'

type SaveProps = {
  icon: 'download' | 'list'
  label: string
  getFile: () => ReceiptFile
}

const Save = ({ icon, label, getFile }: SaveProps) => {
  const { isDownloaded, download } = useDownload()

  return (
    <button
      type="button"
      onClick={() => download(getFile())}
      className="button button-small whitespace-nowrap button-outline max-sm:flex-1 max-sm:px-2"
    >
      <Icon
        name={isDownloaded ? 'check' : icon}
        className="size-5"
      />

      <span aria-live="polite">{isDownloaded ? t('billing.downloaded') : label}</span>
    </button>
  )
}

type ReceiptDownloadsProps = {
  receipts: readonly Receipt[]
  period: Period
  account: Account
}

/** The list on the screen, as a spreadsheet or as every receipt in one file. */
export const ReceiptDownloads = ({ receipts, period, account }: ReceiptDownloadsProps) => {
  return (
    <div className="flex flex-wrap gap-2 max-sm:w-full">
      <Save
        icon="list"
        label={t('billing.spreadsheet')}
        getFile={() => receiptsTable(receipts, period)}
      />

      <Save
        icon="download"
        label={t('billing.downloadAll')}
        getFile={() => receiptsFile(receipts, period, account)}
      />
    </div>
  )
}
