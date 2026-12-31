import type { Session, Subscription } from '#shared/backend'
import { FailureNotice } from '#shared/form'
import { formatDay, formatMoney } from '#shared/format'
import { t } from '#shared/i18n'
import { CheckList, Notice } from '#shared/ui'

import { canAskRefund } from '../billing.service'
import { type CancelWay, useCancel } from '../hooks/use-cancel'
import { ChoiceList } from './choice-list'
import { TaskButtons } from './task-buttons'
import { WhatStays } from './what-stays'

const wayBack = (isCanceled: boolean, onBack: () => void) => {
  return { label: t(isCanceled ? 'billing.keepCanceled' : 'billing.keep'), onBack }
}

type CancelFormProps = {
  session: Session
  subscription: Subscription
  today: string
}

const choicesOf = ({ session, subscription, today }: CancelFormProps) => {
  const { status, usableUntil, refundUntil } = subscription
  const stop = {
    value: 'stop' as const,
    title: t('billing.stopRenewing'),
    text: t('billing.stopRenewingText', { day: formatDay(usableUntil) }),
  }
  const refund = {
    value: 'refund' as const,
    title: t('billing.refundOption'),
    text: t('billing.refundOptionText', {
      amount: formatMoney(session.receipts[0]?.total ?? subscription.price),
      day: formatDay(refundUntil ?? today),
    }),
  }

  if (!canAskRefund(subscription, today)) return [stop]

  // Who already stopped the renewal comes back here only for the money.
  return status === 'canceled' ? [refund] : [stop, refund]
}

const consequencesOf = (way: CancelWay, { usableUntil }: Subscription) => [
  t('billing.noNewCharge'),
  way === 'refund'
    ? t('billing.paidToday')
    : t('billing.paidUntil', { day: formatDay(usableUntil) }),
  t('billing.freeStay'),
]

const submitLabel = (way: CancelWay, hasFailed: boolean) => {
  if (hasFailed) return t('ui.retry')

  return t(way === 'refund' ? 'billing.giveUp' : 'billing.cancel')
}

/** The two ways to leave, with what each one means before it is confirmed. */
export const CancelForm = (props: CancelFormProps) => {
  const { session, subscription, today } = props
  const isCanceled = subscription.status === 'canceled'

  const form = useCancel(isCanceled ? 'refund' : 'stop')

  const isLate = form.error === 'too-late'

  const choices = choicesOf(props)

  return (
    <>
      <WhatStays
        way={form.way}
        subscription={subscription}
        amount={session.receipts[0]?.total ?? subscription.price}
        today={today}
      />

      <form
        onSubmit={(event) => void form.submit(event)}
        className="tile grid gap-6 p-6 xl:order-first xl:col-span-2"
      >
        {choices.length > 1 && (
          <ChoiceList
            label={t('billing.cancelHow')}
            name="cancel"
            choices={choices}
            chosen={form.way}
            onChoose={form.choose}
          />
        )}

        <CheckList items={consequencesOf(form.way, subscription)} />

        {isLate && (
          <Notice title={t('billing.refundLate')}>{t('billing.refundLateText')}</Notice>
        )}

        <FailureNotice
          error={form.error}
          title={t('billing.failedTitle')}
          reassurance={t('billing.nothingChanged')}
        />

        <TaskButtons
          isDanger
          back={wayBack(isCanceled, form.leave)}
          isBusy={form.isBusy}
          busyLabel={t('billing.sending')}
        >
          {submitLabel(form.way, form.error !== null && !isLate)}
        </TaskButtons>
      </form>
    </>
  )
}
