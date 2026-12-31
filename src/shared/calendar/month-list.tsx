import { listMonths, monthOf } from './calendar.service'
import type { MarkedDays, Period } from './calendar.types'

type MonthListProps = {
  year: number
  /** The month the calendar was on. */
  current: string
  limits: Period
  marks: MarkedDays
  onChoose: (month: string) => void
}

/** The months of a year over the place of the days, so nothing around them moves. */
export const MonthList = ({ year, current, limits, marks, onChoose }: MonthListProps) => {
  const marked = new Set([...marks.done].map(monthOf))

  return (
    <ul className="absolute inset-0 grid grid-cols-3 content-around gap-2">
      {listMonths(year).map(({ month, name, short }) => (
        <li
          key={month}
          className="grid"
        >
          <button
            type="button"
            aria-label={name}
            aria-current={month === current}
            disabled={month < monthOf(limits.from) || month > monthOf(limits.to)}
            onClick={() => onChoose(month)}
            className="relative grid h-13 place-items-center rounded-row hover:bg-lift disabled:text-field-edge disabled:hover:bg-transparent aria-current:bg-accent aria-current:text-on-accent"
          >
            {short}

            {marked.has(month) && (
              <span
                aria-hidden="true"
                className={`absolute bottom-2 size-1 rounded-pill ${month === current ? 'bg-on-accent' : 'bg-good'}`}
              />
            )}
          </button>
        </li>
      ))}
    </ul>
  )
}
