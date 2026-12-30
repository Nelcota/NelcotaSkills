import { afterEach, expect, test } from 'bun:test'

import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { cleanup, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'

import { backend } from '#shared/backend'
import { t } from '#shared/i18n'

import { YourDataPage } from './your-data-page'

afterEach(async () => {
  cleanup()
  await backend.account.signOut()
})

const PASSWORD = 'uma frase longa'

test('deleting the account asks for the right password, then says it is gone', async () => {
  const user = userEvent.setup()
  const router = createRouter({
    routeTree: createRootRoute({ component: YourDataPage }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })

  await backend.account.signUp({ email: 'bia@exemplo.com', password: PASSWORD })
  // A new person each time: the demo remembers the accounts until the page reloads.
  await backend.account.confirmEmail({
    email: `${crypto.randomUUID()}@exemplo.com`,
    code: '123456',
  })
  render(<RouterProvider router={router} />)

  await user.click(await screen.findByRole('button', { name: t('yourData.delete') }))
  await user.click(screen.getByRole('button', { name: t('yourData.delete') }))

  expect(screen.getByRole('alert').textContent).toContain(t('form.passwordMissing'))

  const password = screen.getByLabelText(t('yourData.password'))

  await user.type(password, 'outra senha')
  await user.click(screen.getByRole('button', { name: t('yourData.delete') }))

  expect((await screen.findByRole('alert')).textContent).toContain(t('yourData.wrongPassword'))
  expect(backend.readSession()).not.toBeNull()

  await user.clear(password)
  await user.type(password, PASSWORD)
  await user.click(screen.getByRole('button', { name: t('yourData.delete') }))

  expect(await screen.findByRole('heading', { name: t('yourData.doneTitle') })).toBeDefined()
  expect(backend.readSession()).toBeNull()
})
