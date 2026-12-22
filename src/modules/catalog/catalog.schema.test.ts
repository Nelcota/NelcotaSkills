import { expect, test } from 'bun:test'

import { catalogSearchSchema } from './catalog.schema'

test('the address keeps the search, the category and the expanded list', () => {
  const search = { busca: 'foco', tema: 'Visual', todas: true }

  expect(catalogSearchSchema.parse(search)).toEqual({
    busca: 'foco',
    tema: 'Visual',
    todas: true,
  })
})

test('a broken value is dropped instead of failing the page', () => {
  expect(catalogSearchSchema.parse({ busca: ['a'], tema: 3, todas: 'sim' })).toEqual({})
  expect(catalogSearchSchema.parse({})).toEqual({})
})
