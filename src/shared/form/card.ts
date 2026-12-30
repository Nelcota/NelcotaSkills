import { digitsOf } from './document'

/** 0000 0000 0000 0000 */
export const maskCardNumber = (text: string) => {
  return digitsOf(text)
    .slice(0, 16)
    .replaceAll(/(\d{4})(?=\d)/g, '$1 ')
}

/** MM/AA */
export const maskExpiry = (text: string) => {
  return digitsOf(text)
    .slice(0, 4)
    .replace(/^(\d{2})(\d)/, '$1/$2')
}

export const maskSecurityCode = (text: string) => digitsOf(text).slice(0, 4)

/** Whether MM/AA is a real month that has not passed. */
export const readExpiry = (text: string, now: Date): 'incomplete' | 'past' | 'valid' => {
  const digits = digitsOf(text)
  const month = Number(digits.slice(0, 2))

  if (digits.length !== 4 || month < 1 || month > 12) return 'incomplete'

  const end = new Date(2000 + Number(digits.slice(2)), month, 1)

  return end <= now ? 'past' : 'valid'
}
