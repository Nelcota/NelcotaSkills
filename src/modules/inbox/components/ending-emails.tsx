import { Link } from '@tanstack/react-router'

import type { Receipt } from '#shared/backend'
import { formatDay, formatMoney } from '#shared/format'
import { t } from '#shared/i18n'

import { describePlan, findReceipt } from '../inbox.service'
import type { EmailProps } from '../inbox.types'
import { EmailFacts } from './email-facts'
import { EmailFrame } from './email-frame'
import { EmailDay } from './email-objects'
import { EmailActions, EmailAmount, EmailNote, EmailText } from './email-parts'

export const SubscriptionEndedEmail = () => {
  return (
    <EmailFrame title={t('inbox.endedTitle')}>
      <EmailText>{t('inbox.endedText')}</EmailText>

      <EmailActions>
        <Link
          to="/assinar"
          className="button button-ink"
        >
          {t('inbox.endedAction')}
        </Link>
      </EmailActions>
    </EmailFrame>
  )
}

export const SubscriptionCanceledEmail = ({ session }: EmailProps) => {
  const subscription = session?.subscription ?? null

  return (
    <EmailFrame title={t('inbox.canceledTitle')}>
      {subscription !== null && (
        <EmailDay day={subscription.usableUntil}>
          <p className="text-subheading">{t('inbox.usableUntil')}</p>

          <p className="mt-1 text-paper-muted">{formatDay(subscription.usableUntil)}</p>
        </EmailDay>
      )}

      {subscription !== null && (
        <EmailFacts
          rows={[
            { label: t('inbox.plan'), value: describePlan(subscription.plan) },
            { label: t('inbox.nextCharge'), value: t('inbox.none') },
          ]}
        />
      )}

      <EmailActions>
        <Link
          to="/assinatura"
          className="button button-ink"
        >
          {t('inbox.seeSubscription')}
        </Link>
      </EmailActions>

      <EmailNote>{t('inbox.canceledNote')}</EmailNote>
    </EmailFrame>
  )
}

const refundRows = ({ method }: Receipt) => {
  return { label: t('inbox.refundWhere'), value: t(REFUND_PLACES[method.kind]) }
}

const REFUND_PLACES = { pix: 'inbox.refundPix', card: 'inbox.refundCard' } as const

export const RefundEmail = ({ mail, session }: EmailProps) => {
  const receipt = findReceipt(mail, session)
  const id = mail.reference ?? ''

  return (
    <EmailFrame title={t('inbox.refundTitle')}>
      {receipt !== null && <EmailAmount>{formatMoney(receipt.total)}</EmailAmount>}

      <EmailFacts
        rows={[
          { label: t('inbox.refundedOn'), value: formatDay(mail.sentOn) },
          ...(receipt === null ? [] : [refundRows(receipt)]),
          { label: t('inbox.receipt'), value: id },
        ]}
      />

      <EmailActions>
        <Link
          to="/assinatura/recibo"
          search={{ numero: id }}
          className="button button-ink"
        >
          {t('inbox.seeReceipt')}
        </Link>
      </EmailActions>

      <EmailNote>{t('inbox.refundNote')}</EmailNote>
    </EmailFrame>
  )
}
