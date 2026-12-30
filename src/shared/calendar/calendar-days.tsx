import type { ReactNode } from 'react'

import { t } from '#shared/i18n'

import { CalendarDay } from './calendar-day'
import { listCells, monthOf, periodOfMonth } from './calendar.service'
import type { MarkedDays, Period } from './calendar.types'
import { useCalendarKeys } from './use-calendar-keys'

const WEEKDAYS = [
  'calendar.sunday',
  'calendar.monday',
  'calendar.tuesday',
  'calendar.wednesday',
  'calendar.thursday',
  'calendar.friday',
  'calendar.saturday',
] as const

type CalendarDaysProps = {
  month: string
  /** What is chosen, or the only day chosen so far. */
  period: Period
  limits: Period
  marks: MarkedDays
  mark: ReactNode
  today: string
  onMonth: (month: string) => void
  onDay: (day: string) => void
}

/** A period over the whole month says nothing about its days, so they stay clean. */
const shownPeriod = (month: string, period: Period): Period | null => {
  const whole = periodOfMonth(month)

  return period.from <= whole.from && period.to >= whole.to ? null : period
}

/** The day the Tab key reaches: the chosen one, one with a mark, or the first that may be chosen. */
const findReachable = (days: readonly string[], shown: Period | null, marks: MarkedDays) => {
  return (
    days.find((day) => day === shown?.from) ??
    days.find((day) => marks.done.has(day)) ??
    days[0]
  )
}

const lookOf = (day: string, shown: Period | null, marks: MarkedDays) => ({
  isEdge: day === shown?.from || day === shown?.to,
  isInside: shown !== null && day > shown.from && day < shown.to,
  isDone: marks.done.has(day),
  isNext: day === marks.next,
})

/** The days of a month, from Sunday on. The arrows of the keyboard walk them. */
export const CalendarDays = (props: CalendarDaysProps) => {
  const { month, period, limits, marks, mark, today, onMonth, onDay } = props

  const keys = useCalendarKeys({ month, limits, onMonth })

  const cells = listCells(month)
  const shown = shownPeriod(month, period)
  const free = cells.filter(
    (day) => monthOf(day) === month && day >= limits.from && day <= limits.to,
  )
  const reachable = findReachable(free, shown, marks)

  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- the arrows walk its buttons
    <fieldset
      aria-label={t('calendar.days')}
      onKeyDown={keys.onKeyDown}
      className="grid min-w-0 grid-cols-7 place-items-center gap-y-0.5"
    >
      {WEEKDAYS.map((weekday) => (
        <span
          key={weekday}
          aria-hidden="true"
          className="pb-1.5 text-note text-muted"
        >
          {t(weekday)}
        </span>
      ))}

      {cells.map((day) =>
        monthOf(day) === month ? (
          <CalendarDay
            key={day}
            ref={keys.register(day)}
            day={day}
            mark={mark}
            isOff={day < limits.from || day > limits.to}
            isReachable={day === reachable}
            isToday={day === today}
            onChoose={onDay}
            {...lookOf(day, shown, marks)}
          />
        ) : (
          <span
            key={day}
            aria-hidden="true"
            className="grid aspect-square w-full max-w-11 place-items-center text-faint tabular-nums"
          >
            {Number(day.slice(-2))}
          </span>
        ),
      )}
    </fieldset>
  )
}
