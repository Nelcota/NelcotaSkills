import { afterEach, expect, spyOn, test } from 'bun:test'

import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

import { t } from '#shared/i18n'

import { RouteError, ServerError } from './server-error'

const renderServerError = async () => {
  const router = createRouter({
    routeTree: createRootRoute({ component: ServerError }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })

  render(<RouterProvider router={router} />)

  return screen.findByRole('heading', { level: 1 })
}

afterEach(() => {
  cleanup()
})

test('names the failure and offers a way to ask for help', async () => {
  const heading = await renderServerError()

  expect(heading.textContent).toBe(t('errors.serverError'))
  expect(screen.getByText(t('errors.code', { code: '500' }))).toBeDefined()
  expect(screen.getByRole('link', { name: t('app.contact') }).getAttribute('href')).toBe(
    '/ajuda',
  )
})

test('reloads the page when asked to try again', async () => {
  const reload = spyOn(window.location, 'reload').mockImplementation(() => undefined)

  await renderServerError()

  fireEvent.click(screen.getByRole('button', { name: t('ui.retry') }))

  expect(reload).toHaveBeenCalledTimes(1)

  reload.mockRestore()
})

test('inside the router, trying again loads the page again in place', async () => {
  const reload = spyOn(window.location, 'reload').mockImplementation(() => undefined)
  let attempts = 0

  const root = createRootRoute()
  const page = createRoute({
    getParentRoute: () => root,
    path: '/',
    loader: () => {
      attempts += 1

      if (attempts === 1) throw new Error('first load fails')

      return 'loaded'
    },
    component: () => <p>{page.useLoaderData()}</p>,
  })

  const router = createRouter({
    routeTree: root.addChildren([page]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
    defaultErrorComponent: RouteError,
  })

  render(<RouterProvider router={router} />)

  fireEvent.click(await screen.findByRole('button', { name: t('ui.retry') }))

  expect(await screen.findByText('loaded')).toBeDefined()
  expect(reload).not.toHaveBeenCalled()

  reload.mockRestore()
})
