import { afterEach, expect, test } from 'bun:test'

import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'

import type { SkillsMenuData } from '../catalog.types'
import { SkillsMenu } from './skills-menu'

const MENU: SkillsMenuData = {
  groups: [
    { category: 'Textos', names: ['email-writer', 'post-writer'] },
    { category: null, names: ['ui-designer'] },
  ],
  featured: 'email-writer',
}

const renderMenu = async (menu: SkillsMenuData) => {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <SkillsMenu menu={menu} /> }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })

  render(<RouterProvider router={router} />)
  await waitFor(() => expect(router.state.status).toBe('idle'))
}

afterEach(cleanup)

test('each category is a list of its skills, and the ones without a category come together', async () => {
  await renderMenu(MENU)

  const texts = within(screen.getByRole('list', { name: 'Textos' }))
  const others = within(screen.getByRole('list', { name: 'Outras' }))

  expect(texts.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
    '/skills/email-writer',
    '/skills/post-writer',
  ])
  expect(others.getByRole('link', { name: 'ui-designer' })).toBeDefined()
})

test('the last link leads to the whole catalog', async () => {
  await renderMenu(MENU)

  expect(screen.getByRole('link', { name: 'Ver todas as skills' }).getAttribute('href')).toBe(
    '/#skills',
  )
})

test('without skills it says so', async () => {
  await renderMenu({ groups: [], featured: null })

  expect(screen.getByText('Nenhuma skill publicada ainda')).toBeDefined()
  expect(screen.queryByRole('list')).toBeNull()
})
