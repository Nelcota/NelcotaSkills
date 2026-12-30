import { expect, test } from 'bun:test'

import { checkCode, cleanCode, readReturnPath } from './account.service'

test('a pasted code keeps only its six digits', () => {
  expect(cleanCode('482 913')).toBe('482913')
  expect(cleanCode('código: 482-9139')).toBe('482913')
})

test('a missing or short code says what is missing', () => {
  expect(checkCode('')?.problem).toBe('Falta o código.')
  expect(checkCode('4829')?.fix).toBe('Faltam 2 números.')
  expect(checkCode('48291')?.fix).toBe('Falta 1 número.')
  expect(checkCode('482913')).toBeNull()
})

test('signing in only returns to a path of this site', () => {
  expect(readReturnPath('/assinatura')).toBe('/assinatura')
  expect(readReturnPath(undefined)).toBe('/minhas-skills')
  expect(readReturnPath('//outro.com')).toBe('/minhas-skills')
  expect(readReturnPath('/\\outro.com')).toBe('/minhas-skills')
  expect(readReturnPath('https://outro.com')).toBe('/minhas-skills')
  expect(readReturnPath('/entrar')).toBe('/minhas-skills')
})
