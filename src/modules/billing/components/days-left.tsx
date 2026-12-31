import type { Subscription } from '#shared/backend'
import { t } from '#shared/i18n'

import { readCycle } from '../billing.service'

/** Between one blade and the next: a whole month lights up in under half a second. */
const STEP_MS = 14

type DaysLeftProps = {
  subscription: Subscription
  today: string
}

/** A blade of the mark for each day until the next charge. The days that went by are dimmed. */
export const DaysLeft = ({ subscription, today }: DaysLeftProps) => {
  const { left, blades, lit } = readCycle(subscription, today)

  return (
    <span className="grid gap-2.5">
      <span
        aria-hidden="true"
        className="flex h-5 gap-1 px-1"
      >
        {Array.from({ length: blades }, (_, index) => (
          <span
            key={index}
            style={{ animationDelay: `${String(index * STEP_MS)}ms` }}
            className={`flex-1 -skew-x-20 rounded-check ${index < blades - lit ? 'bg-selected' : 'blade-lit bg-accent'}`}
          />
        ))}
      </span>

      <span className="text-note tracking-normal text-muted">
        {left === 1 ? t('billing.dayLeft') : t('billing.daysLeft', { count: left })}
      </span>
    </span>
  )
}
