import { expect, test } from 'bun:test'

import { codeParamSchema } from './code-param'

test('a code is text, even when it is made only of digits', () => {
  expect(codeParamSchema.parse('a1b2')).toBe('a1b2')
  expect(codeParamSchema.parse(1043)).toBe('1043')
  expect(codeParamSchema.parse(undefined)).toBe('')
})
