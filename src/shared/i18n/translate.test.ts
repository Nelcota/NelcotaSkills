import { expect, test } from 'bun:test'

import messages from './pt-BR.json'
import { interpolate, t } from './translate'

test('every catalog message is filled and free of markup', () => {
  for (const group of Object.values(messages)) {
    for (const message of Object.values(group)) {
      expect(message.trim().length).toBeGreaterThan(0)
      expect(message).not.toContain('<')
    }
  }
})

test('the interface speaks Brazilian Portuguese', () => {
  expect(t('app.language')).toBe('pt-BR')
  expect(t('errors.backHome')).toBe('Ir para o início')
})

test('interpolation fills every parameter and refuses missing or non-finite ones', () => {
  expect(interpolate('{count} skills', { count: 3 })).toBe('3 skills')
  expect(interpolate('{count} skills', { count: 0 })).toBe('0 skills')
  expect(interpolate('{name}', { name: '' })).toBe('')
  expect(interpolate('{count} skills')).toBe(messages.errors.unexpected)
  expect(interpolate('{count} skills', { count: Number.NaN })).toBe(messages.errors.unexpected)
  expect(interpolate(undefined)).toBe(messages.errors.unexpected)
  expect(interpolate('   ')).toBe(messages.errors.unexpected)
})
