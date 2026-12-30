import { Link } from '@tanstack/react-router'

import type { Session } from '#shared/backend'
import { t } from '#shared/i18n'
import { AccountPage } from '#shared/layout'

import { buildContract } from '../paper.service'
import { MissingPaper } from './missing-paper'
import type { PaperLink } from './paper-aside'
import { PaperView } from './paper-view'

const LINKS = [
  { text: 'paper.changePlan', to: '/assinatura' },
  { text: 'paper.readTerms', to: '/termos' },
  { text: 'paper.readRefund', to: '/reembolso' },
] as const satisfies readonly PaperLink[]

type ContractProps = {
  session: Session
}

const Contract = ({ session }: ContractProps) => {
  const contract = buildContract(session)

  if (contract === null) {
    return (
      <MissingPaper
        title={t('paper.missingContract')}
        text={t('paper.missingContractText')}
      >
        <Link
          to="/assinatura"
          className="button button-light"
        >
          {t('paper.backToBilling')}
        </Link>
      </MissingPaper>
    )
  }

  return (
    <PaperView
      paper={contract}
      heading={t('billing.contract')}
      links={LINKS}
    />
  )
}

export const ContractPage = () => {
  return <AccountPage isFull>{(session) => <Contract session={session} />}</AccountPage>
}
