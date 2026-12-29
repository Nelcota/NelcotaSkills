import { expect, test } from 'bun:test'

import { catalogSearchSchema } from './catalog.schema'

test('the address keeps the search and the category', () => {
  const search = { busca: 'foco', tema: 'Visual' }

  expect(catalogSearchSchema.parse(search)).toEqual({
    busca: 'foco',
    tema: 'Visual',
  })
})

test('a broken value is dropped instead of failing the page', () => {
  expect(catalogSearchSchema.parse({ busca: ['a'], tema: 3 })).toEqual({})
  expect(catalogSearchSchema.parse({})).toEqual({})
})
