import { afterEach, expect, test } from 'bun:test'

import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { cleanup, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'

import { backend } from '#shared/backend'

import { AccountPage } from './account-page'

afterEach(cleanup)

test('signing out leaves the account once, instead of redirecting without end', async () => {
  // A new person each time: the demo remembers the accounts until the page reloads.
  await backend.account.confirmEmail({
    email: `${crypto.randomUUID()}@exemplo.com`,
    password: 'uma frase longa',
    code: '482913',
  })

  const root = createRootRoute({ component: Outlet })
  const page = createRoute({
    getParentRoute: () => root,
    path: '/minhas-skills',
    component: () => <AccountPage>{(session) => session.account.email}</AccountPage>,
  })
  const signIn = createRoute({
    getParentRoute: () => root,
    path: '/entrar',
    component: () => 'entrar',
  })
  const router = createRouter({
    routeTree: root.addChildren([page, signIn]),
    history: createMemoryHistory({ initialEntries: ['/minhas-skills'] }),
  })
  let navigations = 0

  router.subscribe('onBeforeNavigate', () => {
    navigations += 1

    // Without a stop here, the bug this guards against would hang the test run.
    if (navigations > 20) throw new Error('redirects without end')
  })
  render(<RouterProvider router={router} />)

  // The sheet of a phone has one, and the menu of the person has the other.
  const [leave] = await screen.findAllByRole('button', { name: 'Sair' })

  if (leave === undefined) throw new Error('no way to sign out')

  await userEvent.setup().click(leave)
  await screen.findByText('entrar')

  expect(router.state.location.pathname).toBe('/entrar')
  expect(navigations).toBeLessThan(6)
})
