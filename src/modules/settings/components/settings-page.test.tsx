import { afterEach, beforeEach, expect, test } from 'bun:test'

import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'

import { backend } from '#shared/backend'
import { t } from '#shared/i18n'

import { SettingsPage } from './settings-page'

const WAIT = { timeout: 3000 }

beforeEach(async () => {
  await backend.account.signInWithGoogle()

  render(
    <RouterProvider
      router={createRouter({
        routeTree: createRootRoute({ component: SettingsPage }),
        history: createMemoryHistory({ initialEntries: ['/'] }),
      })}
    />,
  )
  await screen.findByRole('button', { name: t('settings.photo') })
})

afterEach(async () => {
  cleanup()
  await backend.account.signOut()
})

test('an empty name is refused beside the field, and a good one takes its place', async () => {
  const user = userEvent.setup()

  await user.click(screen.getByRole('button', { name: /(Colocar|Editar) nome/ }))
  await user.clear(screen.getByLabelText(t('settings.name')))
  await user.click(screen.getByRole('button', { name: t('settings.save') }))

  expect(screen.getByLabelText(t('settings.name')).getAttribute('aria-invalid')).toBe('true')

  await user.type(screen.getByLabelText(t('settings.name')), '  Ana   Souza ')
  await user.click(screen.getByRole('button', { name: t('settings.save') }))
  await screen.findByRole('button', { name: t('settings.editName') }, WAIT)

  expect(backend.readSession()?.account.name).toBe('Ana Souza')
})

test('a file that is not a photo is refused, and a color is saved when chosen', async () => {
  const user = userEvent.setup({ applyAccept: false })

  await user.click(screen.getByRole('button', { name: t('settings.photo') }))
  await user.upload(
    screen.getByLabelText(t('settings.photoSend')),
    new File(['a'], 'nota.txt', { type: 'text/plain' }),
  )

  expect((await screen.findByRole('alert')).textContent).toBe(t('settings.photoType'))

  await user.click(screen.getByRole('radio', { name: new RegExp(t('settings.sand')) }))
  await waitFor(() => {
    expect(backend.readSession()?.settings?.avatarColor).toBe('sand')
  }, WAIT)
})

test('a theme paints the page at once and stays in the account', async () => {
  const user = userEvent.setup()

  await user.click(screen.getByRole('radio', { name: t('settings.light') }))

  expect(document.querySelector('[data-tone="light"]')).not.toBeNull()

  await waitFor(() => {
    expect(backend.readSession()?.settings?.theme).toBe('light')
  }, WAIT)
  expect(document.querySelector('[data-tone="light"]')).not.toBeNull()
})

test('the news by e-mail start off, and who came through Google may create a password', async () => {
  const user = userEvent.setup()
  const news = screen.getByRole('switch', { name: t('settings.news') })

  expect(news.getAttribute('aria-checked')).toBe('false')
  expect(screen.getByRole('button', { name: t('billing.createPassword') })).toBeDefined()

  await user.click(news)
  await waitFor(() => {
    expect(backend.readSession()?.settings?.hasNewsByEmail).toBe(true)
  }, WAIT)
})

test('less motion reaches the whole page', async () => {
  const user = userEvent.setup()

  expect(document.querySelector('[data-calm="true"]')).toBeNull()

  await user.click(screen.getByRole('switch', { name: t('settings.calm') }))
  await waitFor(() => {
    expect(document.querySelector('[data-calm="true"]')).not.toBeNull()
  }, WAIT)
})

test('without a password, Google cannot be turned off and there is no second step', () => {
  expect(screen.getByText(t('settings.googleOn'))).toBeDefined()
  expect(screen.queryByRole('button', { name: t('settings.googleLeave') })).toBeNull()
  expect(screen.queryByText(t('settings.twoSteps'))).toBeNull()
})
