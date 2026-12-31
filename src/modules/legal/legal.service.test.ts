import { expect, test } from 'bun:test'

import { t } from '#shared/i18n'

import { findCurrentSection } from './legal.service'
import type { LegalBlock, LegalText } from './legal.types'
import { PRIVACY } from './privacy.service'
import { REFUND } from './refund.service'
import { TERMS } from './terms.service'

const textsOf = (block: LegalBlock): readonly LegalText[] => {
  if (block.kind === 'paragraph') return [block]

  if (block.kind === 'list') return block.items

  return block.kind === 'table' ? block.rows.flat() : []
}

test('every gap and link of the three pages has its place in the sentence', () => {
  const texts = [TERMS, PRIVACY, REFUND]
    .flatMap(({ sections }) => sections)
    .flatMap(({ blocks }) => blocks)
    .flatMap(textsOf)

  for (const { text, parts = {} } of texts) {
    const names = Object.keys(parts)
    const sentence = t(text, Object.fromEntries(names.map((name) => [name, `[${name}]`])))

    expect(sentence).not.toBe(t('errors.unexpected'))

    for (const name of names) expect(sentence).toContain(`[${name}]`)
  }
})

test('the section being read is the last one that reached the top', () => {
  const ids = ['a', 'b', 'c']

  const read = (visible: string[], isAtEnd = false) => {
    return findCurrentSection(ids, { visible: new Set(visible), isAtEnd })
  }

  expect(read([])).toBe('a')
  expect(read(['a', 'b'])).toBe('b')
  expect(read(['b'], true)).toBe('c')
})
