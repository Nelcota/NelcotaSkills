import { afterEach, expect, test } from 'bun:test'

import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { cleanup, render, screen, within } from '@testing-library/react'

import { toMenu } from '../catalog.service'
import type { SkillSummary } from '../catalog.types'
import { SkillsMenu } from './skills-menu'

const skill = (name: string, showcaseCount: number, headline: string | null): SkillSummary => ({
  name,
  description: `Descrição de ${name}.`,
  headline,
  summary: null,
  category: null,
  showcaseCount,
})

const renderMenu = async (skills: SkillSummary[]) => {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <SkillsMenu menu={toMenu(skills)} /> }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })

  render(<RouterProvider router={router} />)
  await screen.findByText('Instale no seu assistente')
}

afterEach(cleanup)

test('lists each skill by name with its plain headline, or its description without one', async () => {
  await renderMenu([
    skill('email-writer', 0, 'Cobranças sem rodeio.'),
    skill('ui-designer', 0, null),
  ])

  const list = within(screen.getByRole('list', { name: 'Skills' }))
  const writer = list.getByRole('link', { name: /email-writer/ })

  expect(writer.getAttribute('href')).toBe('/skills/email-writer')
  expect(writer.textContent).toContain('Cobranças sem rodeio.')
  expect(list.getByRole('link', { name: /ui-designer/ }).textContent).toContain(
    'Descrição de ui-designer.',
  )
  expect(screen.getByRole('link', { name: /Ver todas as skills/ }).getAttribute('href')).toBe(
    '/#skills',
  )
})

test('shows four skills at most, and points the assistants to the install section', async () => {
  await renderMenu(['a', 'b', 'c', 'd', 'e'].map((name) => skill(`skill-${name}`, 0, null)))

  expect(screen.queryByRole('link', { name: /skill-e/ })).toBeNull()
  expect(screen.getByRole('link', { name: /Claude Code/ }).getAttribute('href')).toBe(
    '/#como-usar',
  )
})

test('features the skill with the most examples, with its before and after badge', async () => {
  await renderMenu([
    skill('email-writer', 1, null),
    skill('ui-designer', 3, 'Telas sem susto.'),
  ])

  const featured = screen.getByRole('link', { name: /Ver skill/ })

  expect(featured.getAttribute('href')).toBe('/skills/ui-designer')
  expect(featured.textContent).toContain('Telas sem susto.')
  expect(featured.textContent).toContain('Antes e depois')
})

test('without skills it says so and features nothing', async () => {
  await renderMenu([])

  expect(screen.getByText('Nenhuma skill publicada ainda')).toBeDefined()
  expect(screen.queryByText('Ver skill')).toBeNull()
})
