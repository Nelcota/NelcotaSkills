import { afterEach, expect, test } from 'bun:test'

import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'

import { InstallTile } from './install-tile'

const renderTile = async (name: string | null) => {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <InstallTile name={name} /> }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })

  render(<RouterProvider router={router} />)
  await waitFor(() => expect(router.state.status).toBe('idle'))
}

afterEach(cleanup)

test('it shows the command of one skill, copies it and leads to the others', async () => {
  const user = userEvent.setup()

  await renderTile('email-writer')

  expect(
    screen.getAllByRole('heading', { level: 3 }).map((title) => title.textContent),
  ).toEqual(['Escolha uma skill', 'Rode o comando', 'Peça como sempre'])
  expect(screen.getByRole('link', { name: 'Escolher uma skill' }).getAttribute('href')).toBe(
    '/#skills',
  )

  await user.click(screen.getByRole('button', { name: 'Copiar comando' }))

  expect(await navigator.clipboard.readText()).toBe(
    'npx skills add Nelcota/NelcotaSkills --skill email-writer',
  )
  expect(await screen.findByRole('button', { name: 'Copiado' })).toBeDefined()
})

test('with an empty catalog the steps stay, without a command', async () => {
  await renderTile(null)

  expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(3)
  expect(screen.queryByRole('button')).toBeNull()
})
