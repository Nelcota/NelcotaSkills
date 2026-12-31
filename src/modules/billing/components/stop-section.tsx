import { Link } from '@tanstack/react-router'

import type { Subscription } from '#shared/backend'
import { formatDay } from '#shared/format'
import { t } from '#shared/i18n'

import { canAskRefund } from '../billing.service'
import type { PlanState } from '../billing.types'

type StopSectionProps = {
  subscription: Subscription
  state: PlanState
  today: string
}

/** The way out. Who already canceled still finds the refund here while it is in time. */
export const StopSection = ({ subscription, state, today }: StopSectionProps) => {
  const hasRefund = canAskRefund(subscription, today)
  const isRunning = state === 'active' || state === 'past-due'

  if (!isRunning && !(state === 'canceled' && hasRefund)) return null

  const refundUntil = subscription.refundUntil ?? today
  const text = hasRefund
    ? t('billing.stopRefund', { day: formatDay(refundUntil) })
    : t('billing.stop')

  return (
    <section className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 px-6 pt-3 xl:col-span-3">
      <p className="text-note text-muted">{text}</p>

      <Link
        to="/assinatura/cancelar"
        className="flex min-h-11 items-center text-danger hover:underline"
      >
        {t(isRunning ? 'billing.cancel' : 'billing.giveUp')}
      </Link>
    </section>
  )
}
