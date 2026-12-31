import { localInbox, useAction } from '#shared/backend'
import { formatDay } from '#shared/format'
import { t } from '#shared/i18n'

const STEPS = [
  { days: 1, label: 'inbox.nextDay' },
  { days: 7, label: 'inbox.nextWeek' },
  { days: 30, label: 'inbox.nextMonth' },
] as const

type LocalClockProps = {
  today: string
}

/** Moves the calendar of the local site, to see a charge or an ending without waiting for it. */
export const LocalClock = ({ today }: LocalClockProps) => {
  const { isBusy, run } = useAction()

  return (
    <div className="mb-8 flex flex-wrap items-center justify-center gap-3">
      <p
        aria-live="polite"
        className="text-muted"
      >
        {t('inbox.day', { day: formatDay(today) })}
      </p>

      {STEPS.map(({ days, label }) => (
        <button
          key={days}
          type="button"
          disabled={isBusy}
          onClick={() => void run(() => localInbox.moveCalendar(days))}
          className="button button-small button-outline"
        >
          {t(label)}
        </button>
      ))}
    </div>
  )
}
