import { expect, test } from 'bun:test'

import { findRelated, hasReached, listFolder, skillTotals, toDetail } from './skill.service'

// In path order, as the skill reader lists them.
const files = [
  { path: 'README.md', size: 2 },
  { path: 'SKILL.md', size: 10 },
  { path: 'templates/b.md', size: 3 },
]

test('the folder lists SKILL.md first, and each folder in one line with its files and size', () => {
  const more = [...files, { path: 'templates/deep/c.md', size: 4 }]

  expect(listFolder(more)).toEqual([
    { path: 'SKILL.md', size: 10, count: null },
    { path: 'README.md', size: 2, count: null },
    { path: 'templates/', size: 7, count: 2 },
  ])
})

test('related skills share the category, at most three, never the skill itself', () => {
  const page = { headline: 'Peça.', category: 'Textos', icon: null }

  const named = (name: string, category: string | null) => ({
    name,
    description: 'd',
    page: { ...page, category },
  })

  const skills = [
    ...['a', 'b', 'c', 'd', 'e'].map((name) => named(name, 'Textos')),
    named('z', 'Visual'),
  ]

  expect(findRelated(skills, 'b').map((skill) => skill.name)).toEqual(['a', 'c', 'd'])
  expect(findRelated(skills, 'z')).toEqual([])
  expect(findRelated([named('a', null), named('b', null)], 'a')).toEqual([])
})

test('the detail sums the file sizes and keeps the rendered HTML', () => {
  const detail = toDetail({ name: 'a', description: 'd', files, page: null }, '<p>x</p>', [])

  expect(detail.totalSize).toBe(15)
  expect(detail.html).toBe('<p>x</p>')
  expect(detail.files).toEqual(files)
})

test('the page headline and summary come along when the skill has them', () => {
  const page = { headline: 'Peça. Sai pronto.', summary: 'Uma frase.', icon: null, audit: null }
  const detail = toDetail({ name: 'a', description: 'd', files, page }, '', [])

  expect(detail.headline).toBe('Peça. Sai pronto.')
  expect(detail.summary).toBe('Uma frase.')
})

test('a skill with only SKILL.md has one file', () => {
  const single = toDetail(
    { name: 'a', description: 'd', files: [{ path: 'SKILL.md', size: 1 }], page: null },
    '',
    [],
  )

  expect(single.files).toHaveLength(1)
})

test('totals count the files and add up their size', () => {
  const skill = {
    name: 'a',
    description: '',
    headline: null,
    summary: null,
    icon: null,
    audit: null,
    related: [],
    html: '',
    totalSize: 1548,
  }

  expect(skillTotals({ ...skill, files: [{ path: 'SKILL.md', size: 1548 }] })).toBe(
    '1 arquivo · 1,5 kB',
  )
  expect(
    skillTotals({
      ...skill,
      files: [
        { path: 'SKILL.md', size: 1536 },
        { path: 'b.md', size: 12 },
      ],
    }),
  ).toBe('2 arquivos · 1,5 kB')
})

test('a marker counts as reached while on screen and once scrolled past it', () => {
  expect(hasReached({ inView: true })).toBe(true)
  expect(hasReached({ inView: false, entry: { boundingClientRect: { top: -40 } } })).toBe(true)
  expect(hasReached({ inView: false, entry: { boundingClientRect: { top: 900 } } })).toBe(false)
  expect(hasReached({ inView: false })).toBe(false)
})
