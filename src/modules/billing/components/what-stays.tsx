import type { Subscription } from '#shared/backend'
import { formatDay, formatMoney } from '#shared/format'
import { t } from '#shared/i18n'

import type { CancelWay } from '../hooks/use-cancel'
import { AsideSection } from './aside-section'
import { DaysUntil } from './days-until'

type WhatStaysProps = {
  way: CancelWay
  subscription: Subscription
  /** What was paid last, which the refund gives back. */
  amount: number
  today: string
}

/** What the person still has after leaving, the first thing they want to know. */
export const WhatStays = ({ way, subscription, amount, today }: WhatStaysProps) => {
  if (way === 'refund') {
    return (
      <AsideSection title={t('billing.getBack')}>
        <p className="text-block tabular-nums">{formatMoney(amount)}</p>
      </AsideSection>
    )
  }

  return (
    <AsideSection title={t('billing.useUntil', { day: formatDay(subscription.usableUntil) })}>
      <DaysUntil
        day={subscription.usableUntil}
        today={today}
      />
    </AsideSection>
  )
}
