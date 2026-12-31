import { expect, test } from 'bun:test'

import { maskCardNumber, maskExpiry, readExpiry } from './card'
import { checkEmail, suggestEmail } from './email'
import { checkNewPassword } from './password'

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
