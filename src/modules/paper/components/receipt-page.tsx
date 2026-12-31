import { Link } from '@tanstack/react-router'

import type { Session } from '#shared/backend'
import { t } from '#shared/i18n'
import { AccountPage } from '#shared/layout'

import { buildReceipt } from '../paper.service'
import { MissingPaper } from './missing-paper'
import type { PaperLink } from './paper-aside'
import { PaperView } from './paper-view'

const LINKS = [
  { text: 'paper.askAboutCharge', to: '/ajuda' },
  { text: 'paper.seeContract', to: '/assinatura/contrato' },
  { text: 'paper.readRefund', to: '/reembolso' },
] as const satisfies readonly PaperLink[]

type ReceiptPageProps = {
  /** The number in the address. */
  id: string
}

type ReceiptProps = ReceiptPageProps & {
  session: Session
}

const Receipt = ({ id, session }: ReceiptProps) => {
  const receipt = session.receipts.find((item) => item.id === id)

  if (receipt === undefined) {
    return (
      <MissingPaper
        title={t('paper.missingReceipt')}
        text={t('paper.missingReceiptText')}
      >
        <Link
          to="/assinatura/recibos"
          className="button button-light"
        >
          {t('paper.seeReceipts')}
        </Link>
      </MissingPaper>
    )
  }

  return (
    <PaperView
      paper={buildReceipt(receipt, session.account)}
      heading={t('paper.receipt')}
      links={LINKS}
    />
  )
}

export const ReceiptPage = ({ id }: ReceiptPageProps) => {
  return (
    <AccountPage isFull>
      {(session) => (
        <Receipt
          id={id}
          session={session}
        />
      )}
    </AccountPage>
  )
}
