import type { ReactNode, Ref } from 'react'

import { formatDay } from '#shared/format'
import { t } from '#shared/i18n'

export type DayLook = {
  isEdge: boolean
  isInside: boolean
  isDone: boolean
  isNext: boolean
  isToday: boolean
}

type CalendarDayProps = DayLook & {
  ref: Ref<HTMLButtonElement>
  day: string
  /** What stands for a charge, in the place of the number. */
  mark: ReactNode
  isOff: boolean
  isReachable: boolean
  onChoose: (day: string) => void
}

const lookOf = ({ isEdge, isInside, isDone, isNext, isToday }: DayLook) => {
  if (isInside) return 'rounded-none bg-accent-tint'

  if (isDone || isNext) return 'rounded-row hover:bg-lift'

  if (isEdge) return 'rounded-pill bg-accent text-on-accent'

  return `rounded-pill hover:bg-lift ${isToday ? 'border border-field-edge' : ''}`
}

const describe = (day: string, { isDone, isNext }: DayLook) => {
  const name = formatDay(day)

  if (isDone) return t('calendar.dayDone', { day: name })

  return isNext ? t('calendar.dayNext', { day: name }) : name
}

type StampProps = {
  day: string
  mark: ReactNode
  /** In orange: the charge to come, or the day that was chosen. */
  isLit: boolean
}

/** The day of a charge: what was charged takes the place, and the number goes to the corner. */
const Stamp = ({ day, mark, isLit }: StampProps) => {
  return (
    <>
      <span
        className={`absolute top-[8%] left-[10%] grid size-[70%] place-items-center rounded-check ${isLit ? 'bg-accent text-on-accent' : 'bg-light text-ink'}`}
      >
        {mark}
      </span>

      <span className="absolute -right-0.5 -bottom-0.5 rounded-pill bg-(--calendar-paper) px-1 py-0.5 text-note leading-none font-semibold">
        {Number(day.slice(-2))}
      </span>
    </>
  )
}

/** One day of the month: a number, or the mark of what was charged on it. */
export const CalendarDay = (props: CalendarDayProps) => {
  const { ref, day, mark, isOff, isReachable, onChoose, isDone, isNext, isEdge, isInside } =
    props

  return (
    <button
      ref={ref}
      type="button"
      data-day={day}
      disabled={isOff}
      tabIndex={isReachable ? 0 : -1}
      aria-label={describe(day, props)}
      aria-pressed={isEdge || isInside}
      onClick={() => onChoose(day)}
      className={`relative grid aspect-square w-full max-w-11 place-items-center tabular-nums disabled:text-field-edge disabled:hover:bg-transparent ${lookOf(props)}`}
    >
      {isDone || isNext ? (
        <Stamp
          day={day}
          mark={mark}
          isLit={isNext || isEdge}
        />
      ) : (
        Number(day.slice(-2))
      )}
    </button>
  )
}
