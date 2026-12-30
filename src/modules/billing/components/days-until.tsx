import { t } from '#shared/i18n'

import { countDays } from '../billing.service'

/** More blades than this would be too thin to count. */
const MAX_BLADES = 31

type DaysUntilProps = {
  day: string
  today: string
  /** Something stops on that day, so the days are in the color that calls for attention. */
  isUrgent?: boolean
}

/** How many days are left, large, with a blade of the mark for each. Nothing once the day came. */
export const DaysUntil = ({ day, today, isUrgent = false }: DaysUntilProps) => {
  const left = countDays(today, day)

  if (left < 1) return null

  return (
    <div className="grid gap-4">
      <p className={`text-task ${isUrgent ? 'text-accent' : ''}`}>
        {left === 1 ? t('billing.dayLeft') : t('billing.daysLeft', { count: left })}
      </p>

      <span
        aria-hidden="true"
        className="flex h-5 gap-1 px-1"
      >
        {Array.from({ length: Math.min(left, MAX_BLADES) }, (_, index) => (
          <span
            key={index}
            className={`max-w-3 flex-1 -skew-x-20 rounded-check ${isUrgent ? 'bg-accent' : 'bg-info'}`}
          />
        ))}
      </span>
    </div>
  )
}
