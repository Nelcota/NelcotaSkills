const CPF_LENGTH = 11
const CNPJ_LENGTH = 14

export const digitsOf = (text: string) => text.replaceAll(/\D/g, '')

/** Writes the dots and dashes while the person types: a CPF until 11 digits, a CNPJ after. */
export const maskDocument = (text: string) => {
  const digits = digitsOf(text).slice(0, CNPJ_LENGTH)

  if (digits.length <= CPF_LENGTH) {
    return digits
      .replace(/^(\d{3})(\d)/, '$1.$2')
      .replace(/^(\d{3}\.\d{3})(\d)/, '$1.$2')
      .replace(/^(\d{3}\.\d{3}\.\d{3})(\d)/, '$1-$2')
  }

  return digits
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2}\.\d{3})(\d)/, '$1.$2')
    .replace(/^(\d{2}\.\d{3}\.\d{3})(\d)/, '$1/$2')
    .replace(/^(\d{2}\.\d{3}\.\d{3}\/\d{4})(\d)/, '$1-$2')
}

/** The check digit after `digits`, with weights that go down from `top` and restart at 9. */
const checkDigit = (digits: string, top: number) => {
  let weight = top
  let sum = 0

  for (const digit of digits) {
    sum += Number(digit) * weight
    weight = weight === 2 ? 9 : weight - 1
  }

  const rest = sum % 11

  return rest < 2 ? 0 : 11 - rest
}

const hasCheckDigits = (digits: string, tops: readonly [number, number]) => {
  const body = digits.slice(0, -2)
  const first = checkDigit(body, tops[0])
  const second = checkDigit(`${body}${String(first)}`, tops[1])

  return digits.endsWith(`${String(first)}${String(second)}`)
}

export type DocumentState = 'empty' | 'incomplete' | 'invalid' | 'valid'

/** Whether a CPF or CNPJ is whole and its check digits agree. */
export const readDocument = (text: string): DocumentState => {
  const digits = digitsOf(text)

  if (digits === '') return 'empty'

  if (digits.length !== CPF_LENGTH && digits.length !== CNPJ_LENGTH) return 'incomplete'

  if (/^(\d)\1+$/.test(digits)) return 'invalid'

  const tops = digits.length === CPF_LENGTH ? ([10, 11] as const) : ([5, 6] as const)

  return hasCheckDigits(digits, tops) ? 'valid' : 'invalid'
}
