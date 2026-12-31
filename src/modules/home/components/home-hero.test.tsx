import { afterEach, expect, spyOn, test } from 'bun:test'

import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { cleanup, render, screen } from '@testing-library/react'

import { t } from '#shared/i18n'

import { HomeHero } from './home-hero'

const LOGO = { current: null }

afterEach(cleanup)

test('who asks for less motion still sees the opening of the page', async () => {
  const calm = spyOn(globalThis, 'matchMedia').mockReturnValue(
    new Proxy(matchMedia('all'), { get: (_, key) => key === 'matches' }),
  )

  render(
    <RouterProvider
      router={createRouter({
        routeTree: createRootRoute({
          component: () => (
            <HomeHero
              logo={LOGO}
              assistant={{ now: 0, before: null }}
            />
          ),
        }),
        history: createMemoryHistory({ initialEntries: ['/'] }),
      })}
    />,
  )

  const title = await screen.findByRole('heading', { level: 1, name: t('app.name') })

  expect(title.closest('section')?.style.getPropertyValue('--leaving')).toBe('')

  calm.mockRestore()
})
