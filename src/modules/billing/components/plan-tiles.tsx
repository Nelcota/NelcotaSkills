import type { ReactNode } from 'react'

import type { Subscription } from '#shared/backend'
import { formatMoney } from '#shared/format'
import { t } from '#shared/i18n'

import { describeMethod, nextChargeOf } from '../billing.service'
import type { PlanState } from '../billing.types'
import { DaysLeft } from './days-left'
import { StatusBadge } from './status-badge'
import { SummaryTile, TileIcon } from './summary-tile'

type PlanTilesProps = {
  subscription: Subscription
  state: PlanState
  today: string
  /** What the plan costs in other words, and the button that changes it. */
  hint: string
  planAction: ReactNode
  methodAction: ReactNode
}

const TALL = 'md:min-h-60'

/** The plan at a glance: what it costs, when it is charged again and how it is paid. */
export const PlanTiles = (props: PlanTilesProps) => {
  const { subscription, state, today, hint, planAction, methodAction } = props
  const { plan, price, method } = subscription
  const isYearly = plan === 'yearly'

  return (
    <dl className="tile mx-gutter mb-3 grid gap-x-3 md:grid-cols-3 lg:mx-7">
      <SummaryTile
        className={TALL}
        title={t(isYearly ? 'billing.yearly' : 'billing.monthly')}
        aside={<StatusBadge state={state} />}
        action={planAction}
      >
        <span className="text-page whitespace-nowrap tabular-nums lg:text-task xl:text-block wide:text-page">
          {formatMoney(price)}
        </span>{' '}
        <span className="text-lead tracking-normal whitespace-nowrap text-muted">
          {t(isYearly ? 'billing.perYear' : 'billing.perMonth')}
        </span>
        <span className="mt-2 block text-note tracking-normal text-pretty text-muted">
          {hint}
        </span>
      </SummaryTile>

      <SummaryTile
        className={TALL}
        title={t('billing.nextCharge')}
        aside={<TileIcon name="calendar" />}
      >
        {nextChargeOf(subscription, state)}

        {state === 'active' && (
          <span className="mt-6 block">
            <DaysLeft
              subscription={subscription}
              today={today}
            />
          </span>
        )}
      </SummaryTile>

      <SummaryTile
        className={TALL}
        title={t('billing.method')}
        aside={<TileIcon name={method.kind === 'pix' ? 'qr' : 'card'} />}
        action={methodAction}
      >
        {describeMethod(method)}
      </SummaryTile>
    </dl>
  )
}
