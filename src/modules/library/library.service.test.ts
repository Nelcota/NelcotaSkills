import { expect, test } from 'bun:test'

import { ASSISTANTS } from '#shared/ui'

import { describeConnected, listNews, searchSkills } from './library.service'
import type { LibrarySkill } from './library.types'

const buildSkill = (name: string, rest: Partial<LibrarySkill>): LibrarySkill => ({
  name,
  title: name,
  use: '',
  icon: null,
  category: null,
  badge: null,
  news: null,
  isFree: false,
  asks: [],
  labels: { before: 'Antes', after: 'Depois da skill' },
  result: 'De 8 para 0',
  does: [],
  ...rest,
})

const SKILLS = [
  buildSkill('um', { title: 'Menu no lugar', asks: ['O menu cobre a tela no celular'] }),
  buildSkill('dois', {
    category: 'Código',
    news: { date: '2026-12-23', title: 'a', text: '' },
  }),
  buildSkill('tres', { news: { date: '2026-12-27', title: 'b', text: '' } }),
]

const names = (skills: readonly { name: string }[]) => skills.map(({ name }) => name)

test('a search ignores accents and capitals and needs every word', () => {
  expect(names(searchSkills(SKILLS, 'CODIGO'))).toEqual(['dois'])
  expect(names(searchSkills(SKILLS, 'celular menu'))).toEqual(['um'])
  expect(searchSkills(SKILLS, 'menu código')).toEqual([])
  expect(searchSkills(SKILLS, ' ')).toHaveLength(3)
})

test('the news come the latest first, without the skills that did not change', () => {
  expect(names(listNews(SKILLS))).toEqual(['tres', 'dois'])
})

test.each([
  [1, 'Claude conectado'],
  [2, 'Claude e Codex conectados'],
  [3, '3 assistentes conectados'],
])('%d connected is said as "%s"', (count, text) => {
  const all = Object.values(ASSISTANTS)

  expect(describeConnected(all.slice(0, count))).toBe(text)
})
