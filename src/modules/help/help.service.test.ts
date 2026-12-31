import { expect, test } from 'bun:test'

import { t } from '#shared/i18n'

import { EMPTY_DRAFT, findProblems } from './help.service'

test('an empty message is missing everything, and a whole one nothing', () => {
  expect(Object.keys(findProblems(EMPTY_DRAFT))).toEqual(['topic', 'email', 'message'])
  expect(
    findProblems({ topic: 'access', message: 'Não entro.', email: 'ana@exemplo.com' }),
  ).toEqual({})
})

test('an address with no ending is incomplete, and blank text is no message', () => {
  const problems = findProblems({ topic: 'other', message: '   ', email: 'ana@exemplo' })

  expect(problems.email?.problem).toBe(t('form.emailIncomplete'))
  expect(problems.message?.problem).toBe(t('help.messageMissing'))
})
