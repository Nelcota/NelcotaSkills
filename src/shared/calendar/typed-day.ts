const DIGITS = 8

/** Keeps the digits of a date as 18/12/2026 while it is typed. */
export const maskDay = (text: string) => {
  const digits = text.replaceAll(/\D/g, '').slice(0, DIGITS)

  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)]
    .filter((part) => part !== '')
    .join('/')
}

/** Such as 18/12/2026. */
export const writeDay = (day: string) => day.split('-').toReversed().join('/')

/** The day that was typed as YYYY-MM-DD, or null while it is incomplete or does not exist. */
export const readTypedDay = (text: string) => {
  const digits = text.replaceAll(/\D/g, '')

  if (digits.length < DIGITS) return null

  const day = `${digits.slice(4)}-${digits.slice(2, 4)}-${digits.slice(0, 2)}`
  const time = Date.parse(day)

  // 31/02 becomes a day of March, so it is only right when it comes back the same.
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== day) return null

  return day
}

export const isTypedWhole = (text: string) => text.replaceAll(/\D/g, '').length === DIGITS
