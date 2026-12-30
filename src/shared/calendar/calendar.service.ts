import type { Period } from './calendar.types'

const DAY_MS = 86_400_000
const MONTHS = 12
/** Six weeks for every month, so the calendar never changes size. */
const CELLS = 42

const monthName = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' })

const toDay = (time: number) => new Date(time).toISOString().slice(0, 10)

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** A month is written as YYYY-MM. */
export const monthOf = (day: string) => day.slice(0, 7)

export const yearOf = (day: string) => Number(day.slice(0, 4))

export const shiftDay = (day: string, count: number) => toDay(Date.parse(day) + count * DAY_MS)

export const shiftMonth = (month: string, count: number) => {
  const [year = 0, index = 1] = month.split('-').map(Number)

  return toDay(Date.UTC(year, index - 1 + count, 1)).slice(0, 7)
}

export const periodOfMonth = (month: string): Period => ({
  from: `${month}-01`,
  to: shiftDay(`${shiftMonth(month, 1)}-01`, -1),
})

export const periodOfYear = (year: number): Period => ({
  from: `${String(year)}-01-01`,
  to: `${String(year)}-12-31`,
})

export const isSamePeriod = (one: Period, other: Period) => {
  return one.from === other.from && one.to === other.to
}

/** The same two days in the order they come. */
export const orderPeriod = (one: string, other: string): Period => {
  return one < other ? { from: one, to: other } : { from: other, to: one }
}

/** Six weeks from the Sunday before a month starts, with the days of its neighbors around it. */
export const listCells = (month: string): string[] => {
  const { from } = periodOfMonth(month)
  const before = new Date(from).getUTCDay()

  return Array.from({ length: CELLS }, (_, index) => shiftDay(from, index - before))
}

/** Such as "Dezembro de 2026". */
export const nameMonth = (month: string) => {
  return `${nameMonthAlone(month)} de ${month.slice(0, 4)}`
}

/** The month without its year, such as "Dezembro". */
export const nameMonthAlone = (month: string) => {
  return capitalize(monthName.format(new Date(`${month}-01`)))
}

/** The months of a year with their short names. */
export const listMonths = (year: number) => {
  return Array.from({ length: MONTHS }, (_, index) => {
    const month = `${String(year)}-${String(index + 1).padStart(2, '0')}`
    const name = capitalize(monthName.format(new Date(`${month}-01`)))

    return { month, name, short: name.slice(0, 3) }
  })
}
