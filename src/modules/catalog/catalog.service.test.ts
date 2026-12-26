import { expect, test } from 'bun:test'

import {
  countByCategory,
  filterByCategory,
  filterSkills,
  groupSkills,
  indexSkills,
  listCategories,
  nextFrame,
  pickFeatured,
  toMenu,
  toSummary,
} from './catalog.service'

const writer = toSummary({
  name: 'email-writer',
  description: 'Escreve e-mails de cobrança curtos.',
  showcases: [1],
  page: {
    headline: 'Cobranças sem rodeio.',
    summary: 'Escreve a cobrança em três linhas.',
    category: 'Textos',
    tagline: 'Pede sem rodear',
    icon: 'document',
    isFeatured: false,
  },
  files: [{ size: 10 }, { size: 5 }],
})
const designer = toSummary({
  name: 'ui-designer',
  description: 'Refina telas de login.',
  showcases: [],
  page: null,
  files: [],
})
const reviewer = toSummary({
  name: 'code-reviewer',
  description: 'Revisa código.',
  showcases: [1, 2],
  page: null,
  files: [],
})

test('a summary counts showcases and keeps the plain words of the page', () => {
  expect(writer).toEqual({
    name: 'email-writer',
    description: 'Escreve e-mails de cobrança curtos.',
    headline: 'Cobranças sem rodeio.',
    summary: 'Escreve a cobrança em três linhas.',
    category: 'Textos',
    tagline: 'Pede sem rodear',
    icon: 'document',
    isFeatured: false,
    showcaseCount: 1,
    fileCount: 2,
    size: 15,
  })
})

test('a skill without showcase/pagina.md has no headline, summary or category', () => {
  expect(designer.headline).toBeNull()
  expect(designer.category).toBeNull()
  expect(designer.summary).toBeNull()
})

test('the featured skill is the one with the most examples, the first one on a tie', () => {
  expect(pickFeatured([designer, writer, reviewer])).toBe(reviewer)
  expect(pickFeatured([designer, writer])).toBe(writer)
  expect(pickFeatured([designer])).toBe(designer)
})

test('a skill whose page asks to be featured comes before any number of examples', () => {
  const chosen = { ...designer, isFeatured: true }

  expect(pickFeatured([reviewer, chosen])).toBe(chosen)
})

test('no skills, no featured skill', () => {
  expect(pickFeatured([])).toBeNull()
})

test('the menu groups the skills by category, the ones without a category last', () => {
  expect(groupSkills([designer, writer, reviewer])).toEqual([
    {
      category: 'Textos',
      skills: [{ name: 'email-writer', icon: 'document', tagline: 'Pede sem rodear' }],
    },
    {
      category: null,
      skills: [
        { name: 'ui-designer', icon: null, tagline: null },
        { name: 'code-reviewer', icon: null, tagline: null },
      ],
    },
  ])
  expect(toMenu([designer, writer]).featured?.name).toBe('email-writer')
  expect(toMenu([])).toEqual({ groups: [], featured: null })
})

test('the audits close one row a step, rest on the finished one and go on to the next', () => {
  const rows = [2, 1]

  expect(nextFrame({ scene: 0, fixed: -1 }, rows)).toEqual({ scene: 0, fixed: 0 })
  expect(nextFrame({ scene: 0, fixed: 4 }, rows)).toEqual({ scene: 0, fixed: 5 })
  expect(nextFrame({ scene: 0, fixed: 5 }, rows)).toEqual({ scene: 1, fixed: -1 })
  expect(nextFrame({ scene: 1, fixed: 4 }, rows)).toEqual({ scene: 0, fixed: -1 })
})

const index = indexSkills([writer, designer])

test('an empty or blank query returns the same list, untouched', () => {
  expect(filterSkills(index, '')).toBe(index.skills)
  expect(filterSkills(index, '   ')).toBe(index.skills)
})

test('search ignores case and accents and matches name words or description', () => {
  expect(filterSkills(index, 'COBRANCA')).toEqual([writer])
  expect(filterSkills(index, 'email writer')).toEqual([writer])
  expect(filterSkills(index, 'ui-designer')).toEqual([designer])
  expect(filterSkills(index, 'telas login')).toEqual([designer])
})

test('search also matches the headline and summary of the page', () => {
  expect(filterSkills(index, 'rodeio')).toEqual([writer])
  expect(filterSkills(index, 'tres linhas')).toEqual([writer])
})

test('search also matches the category and the words of the menu', () => {
  expect(filterSkills(index, 'textos')).toEqual([writer])
  expect(filterSkills(index, 'rodear')).toEqual([writer])
})

test('the categories in use are listed once each, in pt-BR order', () => {
  const skills = ['Visual', 'Código', 'Textos', 'Código', null].map((category) => ({
    ...designer,
    category,
  }))

  expect(listCategories(skills)).toEqual(['Código', 'Textos', 'Visual'])
  expect(listCategories([designer])).toEqual([])
})

test('each category counts its matches, down to zero', () => {
  expect(countByCategory(['Código', 'Textos'], [writer, designer])).toEqual([
    { category: 'Código', count: 0 },
    { category: 'Textos', count: 1 },
  ])
})

test('a category keeps its own skills and no category keeps the same list', () => {
  const skills = [writer, designer]

  expect(filterByCategory(skills, 'Textos')).toEqual([writer])
  expect(filterByCategory(skills, null)).toBe(skills)
})

test('every word must match', () => {
  expect(filterSkills(index, 'email telas')).toEqual([])
})
