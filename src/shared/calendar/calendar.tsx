import { type ReactNode, useState } from 'react'

import { CalendarDays } from './calendar-days'
import { CalendarHeader } from './calendar-header'
import {
  monthOf,
  nameMonthAlone,
  orderPeriod,
  periodOfMonth,
  shiftMonth,
  yearOf,
} from './calendar.service'
import type { MarkedDays, Period } from './calendar.types'
import { MonthList } from './month-list'
import { Spiral } from './spiral'

type CalendarProps = {
  /** The month on the screen. The page may move it, when a shortcut chooses the period. */
  month: string
  onMonth: (month: string) => void
  period: Period
  /** Two presses make a period; else each one is a day by itself. */
  isRange: boolean
  /** The first and the last day that may be chosen. */
  limits: Period
  marks: MarkedDays
  /** What stands for a charge on its day, such as a logo. */
  mark: ReactNode
  today: string
  onChoose: (period: Period) => void
}

const useChoice = ({
  period,
  isRange,
  onMonth,
  onChoose,
}: Pick<CalendarProps, 'isRange' | 'onChoose' | 'onMonth' | 'period'>) => {
  const [isChoosingMonth, setIsChoosingMonth] = useState(false)
  // The day of the last press, which the next one may turn into a period.
  const [start, setStart] = useState<string | null>(null)

  const chooseDay = (day: string) => {
    // A period chosen some other way in the meantime starts all over.
    const isSecond = isRange && start !== null && period.from === start && period.to === start

    setStart(isRange && !isSecond ? day : null)
    onChoose(orderPeriod(isSecond ? start : day, day))
  }

  const chooseMonth = (next: string) => {
    setStart(null)
    setIsChoosingMonth(false)
    onMonth(next)
    onChoose(periodOfMonth(next))
  }

  return { isChoosingMonth, setIsChoosingMonth, chooseDay, chooseMonth }
}

/** The arrows go through the months, or through the years while a month is chosen. */
const readStep = (month: string, limits: Period, isByYear: boolean) => {
  if (isByYear) {
    return {
      shown: month.slice(0, 4),
      first: String(yearOf(limits.from)),
      last: String(yearOf(limits.to)),
    }
  }

  return { shown: month, first: monthOf(limits.from), last: monthOf(limits.to) }
}

/**
 * A desk calendar, one month at a time, never the browser's own date field. Each
 * press is a day, or two of them a period. The name of
 * the month opens the list of months, where one click chooses a whole one.
 */
export const Calendar = (props: CalendarProps) => {
  const { month, onMonth, period, limits, marks, mark, today } = props

  const { isChoosingMonth, setIsChoosingMonth, chooseDay, chooseMonth } = useChoice(props)

  const { shown, first, last } = readStep(month, limits, isChoosingMonth)

  return (
    <div className="tile desk-calendar p-6 pt-7">
      <Spiral />

      <CalendarHeader
        month={isChoosingMonth ? null : nameMonthAlone(month)}
        year={month.slice(0, 4)}
        isChoosingMonth={isChoosingMonth}
        hasBefore={shown > first}
        hasAfter={shown < last}
        onTitle={() => setIsChoosingMonth(!isChoosingMonth)}
        onStep={(count) => onMonth(shiftMonth(month, isChoosingMonth ? count * 12 : count))}
      />

      <div className="relative mt-2">
        <div className={isChoosingMonth ? 'invisible' : ''}>
          <CalendarDays
            month={month}
            period={period}
            limits={limits}
            marks={marks}
            mark={mark}
            today={today}
            onMonth={onMonth}
            onDay={chooseDay}
          />
        </div>

        {isChoosingMonth && (
          <MonthList
            year={yearOf(month)}
            current={month}
            limits={limits}
            marks={marks}
            onChoose={chooseMonth}
          />
        )}
      </div>
    </div>
  )
}
