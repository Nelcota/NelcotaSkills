import { afterEach, beforeEach, expect, test } from 'bun:test'

import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { cleanup, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'

import { backend } from '#shared/backend'
import { t } from '#shared/i18n'

import { ConnectPage } from './connect-page'

const ORDER = {
  plan: 'monthly',
  name: 'Ana Souza',
  document: '123.456.789-09',
  couponCode: null,
} as const

const CARD = { number: '4242 4242 4242 4242', expiry: '12/30', securityCode: '123' }
const answer = { timeout: 5000 }

beforeEach(async () => {
  // A new person each time: the demo remembers the accounts until the page reloads.
  await backend.account.confirmEmail({
    email: `${crypto.randomUUID()}@exemplo.com`,
    password: 'uma frase longa',
    code: '482913',
  })
  await backend.billing.payWithCard({ order: ORDER, card: CARD })

  const router = createRouter({
    routeTree: createRootRoute({
      loader: () => [{ name: 'a' }, { name: 'b' }],
      component: ConnectPage,
    }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })

  render(<RouterProvider router={router} />)
  await screen.findByRole('heading', { level: 1, name: 'Conecte o seu assistente' })
})

afterEach(async () => {
  cleanup()
  await backend.account.signOut()
  localStorage.clear()
})

test('nothing is asked before the copy; a refusal connects nothing, a yes connects', async () => {
  const user = userEvent.setup()

  expect(screen.queryByText('Esperando o comando')).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Copiar comando' }))
  expect(await screen.findByText('Esperando o comando')).toBeDefined()

  await user.click(await screen.findByRole('button', { name: 'Não fui eu' }, answer))
  await screen.findByText('Acesso negado', undefined, answer)
  expect(backend.readSession()?.devices).toHaveLength(0)

  await user.click(screen.getByRole('button', { name: /Copia/ }))
  await user.click(await screen.findByRole('button', { name: 'Autorizar' }, answer))
  await screen.findByRole('heading', { level: 1, name: 'Claude e Cursor conectados' }, answer)
  expect(backend.readSession()?.devices).toHaveLength(1)
}, 20_000)

test('who has no subscription goes to pay once, code or no code', async () => {
  cleanup()
  await backend.account.confirmEmail({
    email: `${crypto.randomUUID()}@exemplo.com`,
    password: 'uma frase longa',
    code: '482913',
  })

  const root = createRootRoute()
  const connect = createRoute({
    getParentRoute: () => root,
    path: '/conectar',
    component: ConnectPage,
  })
  const pay = createRoute({
    getParentRoute: () => root,
    path: '/assinar',
    // The real page takes a while to arrive: until then the one that redirects is still drawn.
    loader: () => new Promise((resolve) => setTimeout(resolve, 100)),
    component: () => <h1>{t('checkout.title')}</h1>,
  })
  const router = createRouter({
    routeTree: root.addChildren([connect, pay]),
    history: createMemoryHistory({ initialEntries: ['/conectar?codigo=ABCD-2345'] }),
  })
  const visits: string[] = []

  router.subscribe('onBeforeNavigate', ({ toLocation }) => visits.push(toLocation.pathname))

  render(<RouterProvider router={router} />)
  await screen.findByRole('heading', { level: 1, name: t('checkout.title') }, answer)

  expect(visits.filter((path) => path === '/assinar')).toHaveLength(1)
})
