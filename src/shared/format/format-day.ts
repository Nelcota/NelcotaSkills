type DayStyle =
  /** 28 de janeiro de 2027 */
  | 'full'
  /** 28 de jan. de 2027 */
  | 'short'
  /** 28 de janeiro */
  | 'month'
  /** 28/01/2027 */
  | 'numeric'
  /** 28 de jan. */
  | 'brief'

const OPTIONS = {
  full: { day: 'numeric', month: 'long', year: 'numeric' },
  short: { day: 'numeric', month: 'short', year: 'numeric' },
  month: { day: 'numeric', month: 'long' },
  brief: { day: 'numeric', month: 'short' },
  numeric: { day: '2-digit', month: '2-digit', year: 'numeric' },
} as const satisfies Record<DayStyle, Intl.DateTimeFormatOptions>

/** A day such as 2027-01-28 in words. Read as UTC, so no time zone moves it. */
export const formatDay = (day: string, style: DayStyle = 'full') => {
  return new Intl.DateTimeFormat('pt-BR', { ...OPTIONS[style], timeZone: 'UTC' }).format(
    new Date(`${day}T00:00:00Z`),
  )
}
