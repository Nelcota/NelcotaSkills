import { type KeyboardEvent, useRef } from 'react'

import { monthOf, shiftDay } from './calendar.service'
import type { Period } from './calendar.types'

const STEPS: Readonly<Record<string, number>> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -7,
  ArrowDown: 7,
}

type CalendarKeysInput = {
  month: string
  limits: Period
  onMonth: (month: string) => void
}

/** The arrows walk the days, into the month before or after when they leave this one. */
export const useCalendarKeys = ({ month, limits, onMonth }: CalendarKeysInput) => {
  const awaited = useRef<string | null>(null)

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const step = STEPS[event.key]
    const day = event.target instanceof HTMLElement ? event.target.dataset['day'] : undefined

    if (step === undefined || day === undefined) return

    const next = shiftDay(day, step)

    event.preventDefault()

    if (next < limits.from || next > limits.to) return

    if (monthOf(next) === month) {
      event.currentTarget.querySelector<HTMLElement>(`[data-day="${next}"]`)?.focus()

      return
    }

    awaited.current = next
    onMonth(monthOf(next))
  }

  /** Gives the focus to the day the arrows were going to, once its month is on the screen. */
  const register = (day: string) => (element: HTMLButtonElement | null) => {
    if (element === null || awaited.current !== day) return

    awaited.current = null
    element.focus()
  }

  return { onKeyDown, register }
}
