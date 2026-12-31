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

import { backend } from '#shared/backend'

import { SignUpPage } from './sign-up-page'

const renderPage = async () => {
  const root = createRootRoute()
  const page = createRoute({
    getParentRoute: () => root,
    path: '/criar-conta',
    component: SignUpPage,
  })

  const router = createRouter({
    routeTree: root.addChildren([page]),
    history: createMemoryHistory({ initialEntries: ['/criar-conta'] }),
  })

  render(<RouterProvider router={router} />)

  await screen.findByRole('heading', { level: 1, name: 'Crie a sua conta' })
}

const answer = { timeout: 3000 }

afterEach(async () => {
  cleanup()
  await backend.account.signOut()
  localStorage.clear()
})

test('a wrong field says what to fix and takes the focus', async () => {
  const user = userEvent.setup()

  await renderPage()
  await user.type(screen.getByLabelText('E-mail'), 'ana@exemplo')
  await user.type(screen.getByLabelText('Senha'), 'abc12')
  await user.click(screen.getByRole('button', { name: 'Criar conta' }))

  expect(screen.getByText('E-mail incompleto.')).toBeDefined()
  expect(screen.getByText('Senha curta.')).toBeDefined()
  await screen.findByText('Faltam 3 caracteres.', { exact: false })
  expect(document.activeElement).toBe(screen.getByLabelText('E-mail'))
})

test('a slip in the address gets a suggestion, and a taken one the way to sign in', async () => {
  const user = userEvent.setup()

  await renderPage()

  const email = screen.getByLabelText<HTMLInputElement>('E-mail')

  await user.type(email, 'ana@gmial.com')
  await user.click(screen.getByRole('button', { name: 'ana@gmail.com' }))

  expect(email.value).toBe('ana@gmail.com')

  await user.clear(email)
  await user.type(email, 'tem@exemplo.com')
  await user.type(screen.getByLabelText('Senha'), 'uma frase longa')
  await user.click(screen.getByRole('button', { name: 'Criar conta' }))
  await screen.findByText('Esse e-mail já tem conta.', undefined, answer)

  expect(screen.getAllByRole('link', { name: 'Entrar' })).toHaveLength(2)
})

test('the code can be pasted with a space, and creates the account', async () => {
  const user = userEvent.setup()
  // The demo remembers accounts between test files, so this one has to be new.
  const email = `${crypto.randomUUID()}@exemplo.com`

  await renderPage()
  await user.type(screen.getByLabelText('E-mail'), email)
  await user.type(screen.getByLabelText('Senha'), 'uma frase longa')
  await user.click(screen.getByRole('button', { name: 'Criar conta' }))

  const code = await screen.findByLabelText<HTMLInputElement>(
    'Código de 6 números',
    undefined,
    answer,
  )

  await user.type(code, '4829')
  await user.click(screen.getByRole('button', { name: 'Confirmar' }))
  expect(screen.getByText('Código incompleto.')).toBeDefined()

  await user.clear(code)
  await user.click(code)
  await user.paste('482 913')
  expect(code.value).toBe('482913')

  await user.click(screen.getByRole('button', { name: 'Confirmar' }))
  await screen.findByRole('heading', { level: 1, name: 'Conta criada' }, answer)

  expect(screen.getByRole('link', { name: 'Assinar agora' }).getAttribute('href')).toBe(
    '/assinar',
  )
}, 10_000)
