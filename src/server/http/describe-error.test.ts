import { expect, test } from 'bun:test'

import { describeError } from './describe-error'

test('a failure is told without what the person typed', () => {
  const cause = Object.assign(new Error('duplicate key'), { code: '23505' })
  const error = new Error('Failed query: insert params: ana@exemplo.com', { cause })
  const text = describeError(error)

  expect(text).toContain('23505')
  expect(text).toContain('describe-error.test.ts')
  expect(text).not.toContain('ana@exemplo.com')
})

test('anything can be thrown', () => {
  expect(describeError('ana@exemplo.com')).not.toContain('ana')
})
