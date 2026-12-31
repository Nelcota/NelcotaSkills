import { afterEach, expect, test } from 'bun:test'

import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { cleanup, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'

import { t } from '#shared/i18n'

import { HelpPage } from './help-page'

afterEach(() => {
  cleanup()
  localStorage.clear()
})

test('a visitor fixes what is missing, sends the message and gets its number', async () => {
  const router = createRouter({
    routeTree: createRootRoute({ component: HelpPage }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  const user = userEvent.setup()

  render(<RouterProvider router={router} />)
  await screen.findByRole('radio', { name: t('help.access') })

  expect(screen.queryByRole('button', { name: t('help.send') })).toBeNull()

  await user.click(screen.getByRole('radio', { name: t('help.access') }))

  expect(screen.getByRole('link', { name: t('help.forgotPassword') })).toBeDefined()

  await user.click(screen.getByRole('button', { name: t('help.send') }))

  expect(screen.getAllByRole('alert')).toHaveLength(2)
  expect(document.activeElement).toBe(screen.getByRole('textbox', { name: t('help.email') }))

  await user.type(screen.getByRole('textbox', { name: t('help.email') }), 'ana@exemplo.com')
  await user.type(screen.getByRole('textbox', { name: t('help.message') }), 'Não entro.')

  expect(screen.queryByRole('alert')).toBeNull()

  await user.click(screen.getByRole('button', { name: t('help.send') }))

  expect(
    await screen.findByRole('heading', { level: 1, name: t('help.received') }),
  ).toBeDefined()
  expect(screen.getByText(t('help.access'))).toBeDefined()
  expect(screen.getByText('ana@exemplo.com')).toBeDefined()
})
