import { Link } from '@tanstack/react-router'

import { addDays, PLAN_PRICES, type Receipt, type Subscription } from '#shared/backend'
import { formatDay, formatMoney } from '#shared/format'
import { t } from '#shared/i18n'

import { describeMethod, describePlan, findReceipt, renewalTitle } from '../inbox.service'
import type { EmailProps } from '../inbox.types'
import { EmailFacts } from './email-facts'
import { EmailFrame } from './email-frame'
import { EmailDay } from './email-objects'
import { EmailActions, EmailAmount, EmailNote, EmailText } from './email-parts'

const REFUND_DAYS = 7
const GRACE_DAYS = 7

const receiptRows = (receipt: Receipt) => [
  { label: t('inbox.plan'), value: describePlan(receipt.plan) },
  { label: t('inbox.paidOn'), value: formatDay(receipt.paidOn) },
  { label: t('inbox.method'), value: describeMethod(receipt.method) },
  // The message tells what was true the day it was sent, even after a refund.
  { label: t('inbox.nextCharge'), value: formatDay(addDays(receipt.periodEndsOn, 1)) },
]

export const ReceiptEmail = ({ mail, session }: EmailProps) => {
  const receipt = findReceipt(mail, session)
  const id = mail.reference ?? ''

  return (
    <EmailFrame title={t('inbox.paidTitle')}>
      {receipt !== null && <EmailAmount>{formatMoney(receipt.total)}</EmailAmount>}

      <EmailFacts
        rows={[
          ...(receipt === null ? [] : receiptRows(receipt)),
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

        <Link
          to="/assinatura/contrato"
          className="flex min-h-11 items-center justify-center text-ink text-link"
        >
          {t('inbox.seeContract')}
        </Link>
      </EmailActions>

      {receipt !== null && (
        <EmailNote>
          {t('inbox.paidNote', { day: formatDay(addDays(receipt.paidOn, REFUND_DAYS)) })}
        </EmailNote>
      )}
    </EmailFrame>
  )
}

type RenewalFactsProps = {
  subscription: Subscription
}

const RenewalFacts = ({ subscription }: RenewalFactsProps) => {
  const { nextPlan, nextChargeOn, method } = subscription
  const plan = nextPlan ?? subscription.plan

  return (
    <>
      <EmailDay day={nextChargeOn}>
        <EmailAmount>{formatMoney(PLAN_PRICES[plan])}</EmailAmount>

        <p className="mt-1 text-paper-muted">{describeMethod(method)}</p>
      </EmailDay>

      <EmailFacts
        rows={[
          { label: t('inbox.plan'), value: describePlan(plan) },
          { label: t('inbox.chargeOn'), value: formatDay(nextChargeOn) },
          { label: t('inbox.method'), value: describeMethod(method) },
        ]}
      />
    </>
  )
}

export const RenewalEmail = ({ session }: EmailProps) => {
  const subscription = session?.subscription ?? null

  return (
    <EmailFrame title={renewalTitle(session)}>
      {subscription !== null && <RenewalFacts subscription={subscription} />}

      <EmailActions>
        <Link
          to="/assinatura"
          className="button button-ink"
        >
          {t('inbox.seeSubscription')}
        </Link>
      </EmailActions>

      {subscription !== null && (
        <EmailNote>
          {t('inbox.renewalNote', { day: formatDay(subscription.usableUntil, 'month') })}
        </EmailNote>
      )}
    </EmailFrame>
  )
}

export const PaymentFailedEmail = ({ mail, session }: EmailProps) => {
  const subscription = session?.subscription ?? null
  const activeUntil = subscription?.graceUntil ?? addDays(mail.sentOn, GRACE_DAYS)

  return (
    <EmailFrame title={t('inbox.failedTitle')}>
      <EmailDay day={activeUntil}>
        <p className="text-subheading">{t('inbox.activeUntil')}</p>

        <p className="mt-1 text-paper-muted">{formatDay(activeUntil)}</p>
      </EmailDay>

      <div className="mt-6">
        <EmailText>{t('inbox.failedText')}</EmailText>
      </div>

      {subscription !== null && (
        <EmailFacts
          rows={[
            { label: t('inbox.amount'), value: formatMoney(subscription.price) },
            { label: t('inbox.method'), value: describeMethod(subscription.method) },
          ]}
        />
      )}

      <EmailActions>
        <Link
          to="/assinatura"
          className="button button-ink"
        >
          {t('inbox.failedAction')}
        </Link>
      </EmailActions>
    </EmailFrame>
  )
}
