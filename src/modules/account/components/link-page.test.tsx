import { afterEach, expect, test } from 'bun:test'

import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { cleanup, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'

import { backend, demoInbox } from '#shared/backend'

import { LinkPage } from './link-page'

const answer = { timeout: 3000 }

const renderLink = (token: string) => {
  const root = createRootRoute()
  const page = createRoute({
    getParentRoute: () => root,
    path: '/link',
    component: () => <LinkPage token={token} />,
  })

  const router = createRouter({
    routeTree: root.addChildren([page]),
    history: createMemoryHistory({ initialEntries: ['/link'] }),
  })

  render(<RouterProvider router={router} />)
}

afterEach(async () => {
  cleanup()
  await backend.account.signOut()
  localStorage.clear()
})

test('the link of a new account asks for the password, and only then opens it', async () => {
  const user = userEvent.setup()
  // The demo remembers accounts between test files, so this one has to be new.
  const email = `${crypto.randomUUID()}@exemplo.com`

  // Another test of the same process may have left somebody signed in.
  await backend.account.signOut()
  await backend.account.signUp(email)

  renderLink(demoInbox.read()[0]?.secret ?? '')

  const password = await screen.findByLabelText('Senha', undefined, answer)

  expect(backend.readSession()).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Confirmar' }))

  expect(document.activeElement).toBe(password)

  await user.type(password, 'uma frase longa')
  await user.click(screen.getByRole('button', { name: 'Confirmar' }))
  await screen.findByRole('heading', { level: 1, name: 'Conta criada' }, answer)

  expect(backend.readSession()?.account.email).toBe(email)
}, 10_000)
