import type { Session } from '#shared/backend'
import { t } from '#shared/i18n'
import { AccountPage, AppBar, BackButton } from '#shared/layout'

import { useReceiptSearch } from '../hooks/use-receipt-search'
import { useToday } from '../hooks/use-today'
import { filterReceipts, readPeriod } from '../receipts.service'
import type { ReceiptSearch } from '../receipts.types'
import { ReceiptsCalendar } from './receipts-calendar'
import { ReceiptsList } from './receipts-list'

type ReceiptsPageProps = {
  search: ReceiptSearch
}

type ReceiptsProps = ReceiptsPageProps & {
  session: Session
}

const Receipts = ({ session, search }: ReceiptsProps) => {
  const filters = useReceiptSearch(search)

  const period = readPeriod(search, session.receipts, useToday())
  const found = filterReceipts(session.receipts, period, filters.method)

  if (session.receipts.length === 0) {
    return <p className="px-gutter text-lead text-muted lg:px-7">{t('billing.noReceipts')}</p>
  }

  return (
    <div className="grid items-start gap-x-3 gap-y-7 px-gutter pb-12 lg:px-7 xl:grid-cols-3">
      <div className="xl:order-last">
        <ReceiptsCalendar
          session={session}
          period={period}
          filters={filters}
        />
      </div>

      <div className="min-w-0 xl:col-span-2">
        <ReceiptsList
          receipts={found}
          account={session.account}
          period={period}
          filters={filters}
          hasBothMethods={new Set(session.receipts.map(({ method }) => method.kind)).size > 1}
        />
      </div>
    </div>
  )
}

/** Every receipt of a period, with the calendar that chooses it at the side. */
export const ReceiptsPage = ({ search }: ReceiptsPageProps) => {
  return (
    <AccountPage isFull>
      {(session) => (
        <>
          <AppBar
            title={t('billing.receipts')}
            back={<BackButton to="/assinatura" />}
          />

          <Receipts
            session={session}
            search={search}
          />
        </>
      )}
    </AccountPage>
  )
}
