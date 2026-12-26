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
    {
      category: 'Textos',
      skills: [
        { name: 'nelcota-email', icon: 'document', tagline: 'E-mails curtos' },
        { name: 'post-writer', icon: null, tagline: null },
      ],
    },
    { category: null, skills: [{ name: 'ui-designer', icon: null, tagline: null }] },
  ],
  featured: { name: 'nelcota-email', headline: 'Peça um e-mail. Ele já sai curto.' },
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
    '/skills/nelcota-email',
    '/skills/post-writer',
  ])
  expect(others.getByRole('link', { name: 'ui-designer' })).toBeDefined()
})

test('a skill is named without the shared prefix, beside what it cares about', async () => {
  await renderMenu(MENU)

  expect(screen.getByRole('link', { name: 'email E-mails curtos' })).toBeDefined()
})

test('one skill is offered to start with', async () => {
  await renderMenu(MENU)

  const start = screen.getByRole('link', { name: /^Comece por esta/ })

  expect(start.getAttribute('href')).toBe('/skills/nelcota-email')
  expect(start.textContent).toContain('Peça um e-mail. Ele já sai curto.')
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
