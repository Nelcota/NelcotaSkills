import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import type { Session, Subscription } from '#shared/backend'
import { formatDay, formatMoney } from '#shared/format'
import { t } from '#shared/i18n'

import { contractFile, receiptFile } from '../files.service'
import { AsideSection } from './aside-section'
import { DownloadButton } from './download-button'

/** The latest receipts, before the page with all of them. */
const LATEST = 3

type PaperRowProps = {
  link: ReactNode
  note: string | null
  children: ReactNode
}

const PaperRow = ({ link, note, children }: PaperRowProps) => {
  return (
    <li className="flex min-h-16 flex-wrap items-center gap-2.5 lg:gap-5">
      <div className="min-w-0 flex-1 basis-24">
        {link}
        {note !== null && <span className="block text-note text-muted">{note}</span>}
      </div>

      {children}
    </li>
  )
}

type PapersSectionProps = {
  session: Session
  subscription: Subscription
}

const LatestReceipts = ({ session }: Pick<PapersSectionProps, 'session'>) => {
  return session.receipts.slice(0, LATEST).map((receipt) => {
    const day = formatDay(receipt.paidOn, 'short')

    return (
      <PaperRow
        key={receipt.id}
        note={receipt.refundedOn === null ? null : t('billing.refunded')}
        link={
          <Link
            to="/assinatura/recibo"
            search={{ numero: receipt.id }}
            className="text-lead hover:underline sm:whitespace-nowrap"
          >
            {day}
          </Link>
        }
      >
        <b className="text-lead font-normal tabular-nums">{formatMoney(receipt.total)}</b>

        <DownloadButton
          message="billing.downloadReceipt"
          day={day}
          getFile={() => receiptFile(receipt, session.account)}
        />
      </PaperRow>
    )
  })
}

/** The latest receipts and the contract, to read or to keep. */
export const PapersSection = ({ session, subscription }: PapersSectionProps) => {
  const count = session.receipts.length

  return (
    <AsideSection
      title={t('billing.papers')}
      className="xl:col-span-2"
    >
      <ul>
        <LatestReceipts session={session} />

        <PaperRow
          note={t('billing.acceptedOn', { day: formatDay(subscription.startedOn, 'short') })}
          link={
            <Link
              to="/assinatura/contrato"
              className="text-lead hover:underline sm:whitespace-nowrap"
            >
              {t('billing.contract')}
            </Link>
          }
        >
          <DownloadButton
            message="billing.downloadContract"
            getFile={() => contractFile(session)}
          />
        </PaperRow>
      </ul>

      {count > LATEST && (
        <Link
          to="/assinatura/recibos"
          className="mt-4 button button-small self-start button-outline"
        >
          {t('billing.allReceipts', { count })}
        </Link>
      )}
    </AsideSection>
  )
}
