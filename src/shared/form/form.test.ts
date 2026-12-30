import { expect, test } from 'bun:test'

import { maskCardNumber, maskExpiry, readExpiry } from './card'
import { maskDocument, readDocument } from './document'
import { checkEmail, suggestEmail } from './email'
import { checkNewPassword } from './password'

test('a CPF or CNPJ is masked while it is typed', () => {
  expect(maskDocument('1234')).toBe('123.4')
  expect(maskDocument('12345678909')).toBe('123.456.789-09')
  expect(maskDocument('11222333000181')).toBe('11.222.333/0001-81')
  expect(maskDocument('112223330001819999')).toBe('11.222.333/0001-81')
})

test('the check digits tell a real document from a made up one', () => {
  expect(readDocument('')).toBe('empty')
  expect(readDocument('123.456')).toBe('incomplete')
  expect(readDocument('123.456.789-09')).toBe('valid')
  expect(readDocument('123.456.789-00')).toBe('invalid')
  expect(readDocument('111.111.111-11')).toBe('invalid')
  expect(readDocument('11.222.333/0001-81')).toBe('valid')
})

test('an e-mail needs its ending, and a slip gets a suggestion', () => {
  expect(checkEmail(' ana@exemplo.com ')).toBeNull()
  expect(checkEmail('')).not.toBeNull()
  expect(checkEmail('ana@exemplo')).not.toBeNull()
  expect(suggestEmail('ana@gmial.com')).toBe('ana@gmail.com')
  expect(suggestEmail('ana@exemplo.com')).toBeNull()
})

test('a new password needs eight characters', () => {
  expect(checkNewPassword('')).not.toBeNull()
  expect(checkNewPassword('1234567')?.fix).toBe('Falta 1 caractere.')
  expect(checkNewPassword('12345678')).toBeNull()
})

test('the card fields take the shape of the card', () => {
  const now = new Date(2026, 11, 29)

  expect(maskCardNumber('4242424242424242')).toBe('4242 4242 4242 4242')
  expect(maskExpiry('1230')).toBe('12/30')
  expect(readExpiry('12/30', now)).toBe('valid')
  expect(readExpiry('11/26', now)).toBe('past')
  expect(readExpiry('13/30', now)).toBe('incomplete')
})
