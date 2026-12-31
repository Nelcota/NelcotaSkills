import { expect, test } from 'bun:test'

import { type DocumentState, hideDocument, maskDocument, readDocument } from './document'

test.each([
  ['1234', '123.4'],
  ['12345678909', '123.456.789-09'],
  ['11222333000181', '11.222.333/0001-81'],
  ['112223330001819999', '11.222.333/0001-81'],
  // A letter tells it is a CNPJ before it is long enough to be one.
  ['12a', '12.A'],
  ['12abc34501de35', '12.ABC.345/01DE-35'],
])('%s is written as %s', (typed, shown) => {
  expect(maskDocument(typed)).toBe(shown)
})

test.each<[string, DocumentState]>([
  ['', 'empty'],
  [' . - ', 'empty'],
  ['123.456', 'incomplete'],
  ['1234567890A', 'incomplete'],
  ['123.456.789-09', 'valid'],
  ['123.456.789-00', 'invalid'],
  ['111.111.111-11', 'invalid'],
  ['11.222.333/0001-81', 'valid'],
  ['11.222.333/0001-82', 'invalid'],
  // The example of the Receita Federal.
  ['12.ABC.345/01DE-35', 'valid'],
  ['12.abc.345/01de-35', 'valid'],
  ['12.ABC.345/01DE-36', 'invalid'],
])('%s is %s', (typed, state) => {
  expect(readDocument(typed)).toBe(state)
})

test('a receipt shows only the middle of the number', () => {
  expect(hideDocument('529.982.247-25')).toBe('***.982.247-**')
  expect(hideDocument('12.ABC.345/01DE-35')).toBe('**.ABC.345/****-**')
})
