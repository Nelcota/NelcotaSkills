const CPF_LENGTH = 11
const CNPJ_LENGTH = 14

/** The value of a character in a check digit: 0 to 9 as they are, and A is 17. */
const ZERO = 48

/** Only what counts. A CNPJ may have letters since July 2026, except in its two check digits. */
const cleanDocument = (text: string) => text.toUpperCase().replaceAll(/[^0-9A-Z]/g, '')

const isCpf = (text: string) => /^\d{0,11}$/.test(text)

/** Writes the dots and dashes while the person types: a CPF until 11 digits, a CNPJ after. */
export const maskDocument = (text: string) => {
  const typed = cleanDocument(text).slice(0, CNPJ_LENGTH)

  if (isCpf(typed)) {
    return typed
      .replace(/^(\d{3})(\d)/, '$1.$2')
      .replace(/^(\d{3}\.\d{3})(\d)/, '$1.$2')
      .replace(/^(\d{3}\.\d{3}\.\d{3})(\d)/, '$1-$2')
  }

  return typed
    .replace(/^(\w{2})(\w)/, '$1.$2')
    .replace(/^(\w{2}\.\w{3})(\w)/, '$1.$2')
    .replace(/^(\w{2}\.\w{3}\.\w{3})(\w)/, '$1/$2')
    .replace(/^(\w{2}\.\w{3}\.\w{3}\/\w{4})(\w)/, '$1-$2')
}

/** The check digit after `body`, with weights that go down from `top` and restart at 9. */
const checkDigit = (body: string, top: number) => {
  let weight = top
  let sum = 0

  for (const character of body) {
    sum += (character.charCodeAt(0) - ZERO) * weight
    weight = weight === 2 ? 9 : weight - 1
  }

  const rest = sum % 11

  return rest < 2 ? 0 : 11 - rest
}

const hasCheckDigits = (typed: string, tops: readonly [number, number]) => {
  const body = typed.slice(0, -2)
  const first = checkDigit(body, tops[0])
  const second = checkDigit(`${body}${String(first)}`, tops[1])

  return typed.endsWith(`${String(first)}${String(second)}`)
}

export type DocumentState = 'empty' | 'incomplete' | 'invalid' | 'valid'

/** Whether a CPF or CNPJ is whole and its check digits agree. */
export const readDocument = (text: string): DocumentState => {
  const typed = cleanDocument(text)

  if (typed === '') return 'empty'

  const isWholeCpf = typed.length === CPF_LENGTH && isCpf(typed)

  if (!isWholeCpf && typed.length !== CNPJ_LENGTH) return 'incomplete'

  if (/^(.)\1+$/.test(typed)) return 'invalid'

  return hasCheckDigits(typed, isWholeCpf ? [10, 11] : [5, 6]) ? 'valid' : 'invalid'
}

/** Keeps the middle of a CPF or CNPJ, as the receipts print it. */
export const hideDocument = (text: string) => {
  const typed = cleanDocument(text)

  if (typed.length === CPF_LENGTH) return `***.${typed.slice(3, 6)}.${typed.slice(6, 9)}-**`

  return `**.${typed.slice(2, 5)}.${typed.slice(5, 8)}/****-**`
}
