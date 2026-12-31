import { afterEach, expect, test } from 'bun:test'

import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { act, cleanup, render, screen } from '@testing-library/react'

import { t } from '#shared/i18n'

import { RouteError } from './server-error'

afterEach(() => {
  cleanup()
})

test('a page that broke without internet says so, and says when it comes back', async () => {
  let isOnline = false

  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => isOnline })

  const root = createRootRoute()
  const page = createRoute({
    getParentRoute: () => root,
    path: '/',
    loader: () => {
      throw new Error('no connection')
    },
    errorComponent: RouteError,
  })

  render(
    <RouterProvider
      router={createRouter({
        routeTree: root.addChildren([page]),
        history: createMemoryHistory({ initialEntries: ['/'] }),
      })}
    />,
  )

  expect(await screen.findByRole('heading', { name: t('errors.offline') })).toBeDefined()

  isOnline = true
  act(() => {
    window.dispatchEvent(new Event('online'))
  })

  expect(screen.getByRole('heading', { name: t('errors.online') })).toBeDefined()
  expect(screen.getByRole('button', { name: t('errors.goOn') })).toBeDefined()

  Reflect.deleteProperty(navigator, 'onLine')
})
