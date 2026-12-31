import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

import type { PlanState } from '../billing.types'

const STATUS = {
  active: 'billing.statusActive',
  'past-due': 'billing.statusPastDue',
  canceled: 'billing.statusCanceled',
  refunded: 'billing.statusEnded',
  ended: 'billing.statusEnded',
} as const satisfies Record<PlanState, string>

type StatusBadgeProps = {
  state: PlanState
}

export const StatusBadge = ({ state }: StatusBadgeProps) => {
  return (
    <span
      className={`flex items-center gap-1.75 rounded-pill bg-raised px-3 py-1 text-note whitespace-nowrap ${state === 'active' ? 'text-good' : 'text-info'}`}
    >
      {state === 'active' && (
        <Icon
          name="check"
          className="size-4"
        />
      )}

      {t(STATUS[state])}
    </span>
  )
}
