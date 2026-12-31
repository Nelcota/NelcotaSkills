import type { Account, Receipt } from '#shared/backend'
import type { Period } from '#shared/calendar'
import { formatMoney } from '#shared/format'
import { t } from '#shared/i18n'
import { Segments } from '#shared/ui'

import type { ReceiptFilters } from '../hooks/use-receipt-search'
import { describePeriod, sumReceipts } from '../receipts.service'
import { ReceiptDownloads } from './receipt-downloads'
import { ReceiptRow } from './receipt-row'

type ReceiptsListProps = {
  receipts: readonly Receipt[]
  account: Account
  period: Period
  filters: ReceiptFilters
  /** Only who paid in both ways has something to choose between. */
  hasBothMethods: boolean
}

const describeFound = (count: number, period: Period) => {
  const words = describePeriod(period)

  if (count === 0) return t('billing.noneFound', { period: words })

  if (count === 1) return t('billing.oneFound', { period: words })

  return t('billing.manyFound', { count, period: words })
}

const NothingFound = ({ onClear }: { onClear: () => void }) => {
  return (
    <button
      type="button"
      onClick={onClear}
      className="mt-6 button button-small button-outline xl:ml-6"
    >
      {t('billing.clearFilters')}
    </button>
  )
}

const methods = () => {
  return [
    { value: 'all', name: t('billing.everyMethod') },
    { value: 'pix', name: t('billing.pixShort') },
    { value: 'card', name: t('billing.cardShort') },
  ] as const
}

/** The most important thing of the page: how much was paid in the period. */
const Total = ({ receipts, period }: Pick<ReceiptsListProps, 'period' | 'receipts'>) => {
  return (
    <output className="block xl:pt-6">
      <span className="block text-block tabular-nums">
        {formatMoney(sumReceipts(receipts))}
      </span>

      <span className="mt-1 block text-muted">{describeFound(receipts.length, period)}</span>
    </output>
  )
}

/** The line over the list: which receipts are on it, and the ways to take them. */
const Toolbar = (props: ReceiptsListProps) => {
  const { receipts, account, period, filters, hasBothMethods } = props

  return (
    <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 xl:pr-6">
      {hasBothMethods && (
        <Segments
          label={t('billing.paidBy')}
          name="receipts-method"
          options={methods()}
          chosen={filters.method}
          onChoose={filters.chooseMethod}
          isLabelHidden
        />
      )}

      {receipts.length > 0 && (
        <div className="max-sm:w-full sm:ml-auto">
          <ReceiptDownloads
            receipts={receipts}
            period={period}
            account={account}
          />
        </div>
      )}
    </div>
  )
}

/** What was paid in the period, and the receipts under it, straight on the page. */
export const ReceiptsList = (props: ReceiptsListProps) => {
  const { receipts, account, period, filters } = props

  return (
    <section aria-label={t('billing.receipts')}>
      <Total
        receipts={receipts}
        period={period}
      />

      <Toolbar {...props} />

      {receipts.length === 0 ? (
        <NothingFound onClear={filters.clear} />
      ) : (
        <ul className="mt-4">
          {receipts.map((receipt) => (
            <ReceiptRow
              key={receipt.id}
              receipt={receipt}
              account={account}
            />
          ))}
        </ul>
      )}
    </section>
  )
}
