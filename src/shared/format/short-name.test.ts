import { expect, test } from 'bun:test'

import { shortName } from './short-name'

test('the prefix every skill shares is dropped, and only that', () => {
  expect(shortName('nelcota-docs-first')).toBe('docs-first')
  expect(shortName('email-writer')).toBe('email-writer')
  expect(shortName('nelcota-')).toBe('nelcota-')
})
