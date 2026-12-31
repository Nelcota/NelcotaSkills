import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

type ArrowProps = {
  icon: 'chevron' | 'left'
  label: string
  isOff: boolean
  onClick: () => void
}

const Arrow = ({ icon, label, isOff, onClick }: ArrowProps) => {
  return (
    <button
      type="button"
      aria-label={label}
      aria-disabled={isOff}
      onClick={() => {
        if (!isOff) onClick()
      }}
      className="grid size-11 place-items-center rounded-pill hover:bg-lift aria-disabled:text-field-edge aria-disabled:hover:bg-transparent"
    >
      <Icon
        name={icon}
        className="size-5"
      />
    </button>
  )
}

type CalendarHeaderProps = {
  /** Null while a month is being chosen: then only the year is on the screen. */
  month: string | null
  year: string
  isChoosingMonth: boolean
  hasBefore: boolean
  hasAfter: boolean
  onTitle: () => void
  onStep: (count: number) => void
}

/** The month on the screen, which opens the list of months, and the arrows to the ones beside it. */
export const CalendarHeader = ({
  month,
  year,
  isChoosingMonth,
  hasBefore,
  hasAfter,
  onTitle,
  onStep,
}: CalendarHeaderProps) => {
  return (
    <div className="flex items-center justify-between">
      <button
        type="button"
        aria-expanded={isChoosingMonth}
        aria-label={t('calendar.chooseMonth', {
          month: month === null ? year : `${month} ${year}`,
        })}
        onClick={onTitle}
        className="-ml-2.5 flex min-h-11 items-center gap-1 rounded-row pr-1 pl-2.5 text-lead whitespace-nowrap hover:bg-lift"
      >
        <span aria-live="polite">
          {month !== null && <span className="font-semibold">{`${month} `}</span>}
          <span className={month === null ? 'font-semibold' : 'text-muted'}>{year}</span>
        </span>

        <Icon
          name="down"
          className={`size-4.5 text-muted transition-transform ${isChoosingMonth ? 'rotate-180' : ''}`}
        />
      </button>

      <div className="-mr-3 flex">
        <Arrow
          icon="left"
          label={t(isChoosingMonth ? 'calendar.yearBefore' : 'calendar.monthBefore')}
          isOff={!hasBefore}
          onClick={() => onStep(-1)}
        />

        <Arrow
          icon="chevron"
          label={t(isChoosingMonth ? 'calendar.yearAfter' : 'calendar.monthAfter')}
          isOff={!hasAfter}
          onClick={() => onStep(1)}
        />
      </div>
    </div>
  )
}
