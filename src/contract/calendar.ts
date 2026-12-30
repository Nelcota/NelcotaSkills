import type { Plan } from './backend-types.ts'

const pad = (value: number) => String(value).padStart(2, '0')

/** A day as YYYY-MM-DD, in the person's own time zone. */
export const toDay = (date: Date) => {
  return `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

const fromDay = (day: string) => {
  const [year = 1970, month = 1, date = 1] = day.split('-').map(Number)

  return new Date(year, month - 1, date)
}

export const addDays = (day: string, count: number) => {
  const date = fromDay(day)

  date.setDate(date.getDate() + count)

  return toDay(date)
}

/**
 * The same day a month or a year later, or the last day of a shorter month. A plan that renews
 * says the day it started, so that who began on the 31st goes back to it after February.
 */
export const addPeriod = (day: string, plan: Plan, startedOn = day) => {
  const from = fromDay(day)
  const months = plan === 'yearly' ? 12 : 1
  const target = new Date(from.getFullYear(), from.getMonth() + months, 1)
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate()

  target.setDate(Math.min(fromDay(startedOn).getDate(), lastDay))

  return toDay(target)
}
