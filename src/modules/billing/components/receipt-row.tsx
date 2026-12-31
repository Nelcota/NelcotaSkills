import { Link } from '@tanstack/react-router'

import type { Account, Receipt } from '#shared/backend'
import { formatDay, formatMoney } from '#shared/format'
import { t } from '#shared/i18n'

import { describeMethod } from '../billing.service'
import { receiptFile } from '../files.service'
import { DownloadButton } from './download-button'

type ReceiptRowProps = {
  receipt: Receipt
  account: Account
}

export const ReceiptRow = ({ receipt, account }: ReceiptRowProps) => {
  const { id, paidOn, method, total, refundedOn } = receipt
  const day = formatDay(paidOn, 'short')

  return (
    <li className="grid grid-cols-2 items-center gap-x-3 py-3 max-md:grid-cols-[minmax(0,1fr)_auto]">
      <p className="min-w-0">
        <Link
          to="/assinatura/recibo"
          search={{ numero: id }}
          className="text-lead hover:underline"
        >
          {day}
        </Link>

        <span className="block text-note text-muted">{t('billing.receiptNumber', { id })}</span>
      </p>

      <div className="flex items-center justify-between gap-4 xl:pr-6">
        <p className="max-md:text-right">
          <span className="block text-lead tabular-nums">{formatMoney(total)}</span>

          <span className="block text-note text-muted">
            {refundedOn === null ? describeMethod(method) : t('billing.refunded')}
          </span>
        </p>

        <DownloadButton
          message="billing.downloadReceipt"
          day={day}
          getFile={() => receiptFile(receipt, account)}
        />
      </div>
    </li>
  )
}
