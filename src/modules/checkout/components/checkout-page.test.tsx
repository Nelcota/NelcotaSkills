import { afterEach, beforeEach, expect, setSystemTime, test } from 'bun:test'

import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { cleanup, render, screen, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'

import { backend } from '#shared/backend'

import { CheckoutPage } from './checkout-page'

const answer = { timeout: 4000 }

/** The coupon is also in the form, for phones: the tests use the one of the summary. */
const findSummary = () => within(screen.getByRole('complementary'))

const applyCoupon = async (user: ReturnType<typeof userEvent.setup>, code: string) => {
  const field = findSummary().getByLabelText('Cupom')

  await user.clear(field)
  await user.type(field, code)
  await user.click(findSummary().getByRole('button', { name: 'Aplicar' }))
}

const typeBuyer = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.type(screen.getByLabelText('Nome completo ou razão social'), 'Ana Souza')
  await user.type(screen.getByLabelText('CPF ou CNPJ'), '12345678909')
}

beforeEach(async () => {
  // A new person each time: the demo remembers the accounts until the page reloads.
  await backend.account.confirmEmail({
    email: `${crypto.randomUUID()}@exemplo.com`,
    password: 'uma frase longa',
    code: '482913',
  })

  const router = createRouter({
    routeTree: createRootRoute({ component: CheckoutPage }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })

  render(<RouterProvider router={router} />)
  await screen.findByRole('heading', { level: 1, name: 'Pagamento' })
})

afterEach(async () => {
  cleanup()
  setSystemTime()
  await backend.account.signOut()
  localStorage.clear()
})

test('a coupon changes the total, and one of the yearly plan falls with the monthly', async () => {
  const user = userEvent.setup()

  await applyCoupon(user, 'anual10')
  await findSummary().findByText('Este cupom vale só no plano anual.', undefined, answer)

  await user.click(screen.getByRole('radio', { name: /Anual/ }))
  await user.click(findSummary().getByRole('button', { name: 'Aplicar' }))
  await findSummary().findByText('ANUAL10 aplicado', undefined, answer)
  expect(findSummary().getByText('R$ 809,10')).toBeDefined()

  await user.click(screen.getByRole('radio', { name: /Mensal/ }))
  await findSummary().findByText('Este cupom vale só no plano anual.', undefined, answer)
  expect(findSummary().getAllByText('R$ 99,90').length).toBeGreaterThan(0)
}, 15_000)

test('a coupon typed and not applied blocks paying, and nothing goes without the yes', async () => {
  const user = userEvent.setup()

  await typeBuyer(user)
  await user.type(findSummary().getByLabelText('Cupom'), 'nelcota10')
  await user.click(screen.getByRole('button', { name: /Gerar o Pix/ }))

  expect(findSummary().getByText('Cupom ainda não aplicado.')).toBeDefined()
  expect(screen.getByText('Falta autorizar a renovação.')).toBeDefined()
  expect(screen.queryByText('Pague com Pix')).toBeNull()
})

test('a refused card charges nothing, and the Pix pays instead', async () => {
  const user = userEvent.setup()

  await typeBuyer(user)
  await user.click(screen.getByRole('radio', { name: /Cartão de crédito/ }))
  await user.type(screen.getByLabelText('Número do cartão'), '4000000000000002')
  await user.type(screen.getByLabelText('Validade'), '1230')
  await user.type(screen.getByLabelText('Código'), '123')
  await user.click(screen.getByRole('checkbox'))
  await user.click(screen.getByRole('button', { name: /Assinar por/ }))
  await screen.findByText('O banco recusou este cartão.', undefined, answer)
  expect(backend.readSession()?.subscription).toBeNull()

  await user.click(screen.getByRole('radio', { name: /Pix automático/ }))
  await user.click(screen.getByRole('button', { name: /Gerar o Pix/ }))
  await screen.findByRole('heading', { level: 1, name: 'Pague com Pix' }, answer)

  // The demo's bank pays after six seconds: skip them.
  setSystemTime(new Date(Date.now() + 7000))
  await screen.findByRole('heading', { level: 1, name: 'Pagamento confirmado' }, answer)

  expect(screen.getByRole('link', { name: 'Conectar o assistente' }).getAttribute('href')).toBe(
    '/conectar',
  )
  expect(backend.readSession()?.subscription?.status).toBe('active')
}, 15_000)

test('an old code stops working and another one can be asked for', async () => {
  const user = userEvent.setup()

  await typeBuyer(user)
  await user.click(screen.getByRole('checkbox'))
  await user.click(screen.getByRole('button', { name: /Gerar o Pix/ }))
  await screen.findByRole('heading', { level: 1, name: 'Pague com Pix' }, answer)

  setSystemTime(new Date(Date.now() + 16 * 60 * 1000))
  await screen.findByText('Este código venceu', undefined, answer)
  await user.click(screen.getByRole('button', { name: 'Gerar outro código' }))
  await screen.findByText('Esperando o banco', undefined, answer)
}, 15_000)
