import { afterEach, expect, test } from 'bun:test'

import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { act, cleanup, render, screen } from '@testing-library/react'

import { t } from '#shared/i18n'

import { useRouteFocus } from './use-route-focus'

const HOME_TITLE = t('errors.notFound')
const SECTION_TITLE = t('errors.serverError')
const SKILL_TITLE = t('errors.backHome')

const toSkill = { to: '/skills/$name', params: { name: 'email-writer' } } as const

const Layout = () => {
  useRouteFocus()

  return (
    <main>
      <Outlet />
    </main>
  )
}

const renderSite = async () => {
  const rootRoute = createRootRoute({ component: Layout })

  const home = createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    component: () => (
      <>
        <h1>{HOME_TITLE}</h1>

        <section id="skills">
          <h2>{SECTION_TITLE}</h2>
        </section>
      </>
    ),
  })

  const skill = createRoute({
    getParentRoute: () => rootRoute,
    path: '/skills/$name',
    component: () => <h1>{SKILL_TITLE}</h1>,
  })

  const router = createRouter({
    routeTree: rootRoute.addChildren([home, skill]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })

  render(<RouterProvider router={router} />)
  await screen.findByRole('heading', { name: HOME_TITLE })

  return router
}

afterEach(() => {
  cleanup()
})

test('the first load leaves the focus where the browser put it', async () => {
  await renderSite()

  expect(document.activeElement).toBe(document.body)
})

test('opening another page focuses its title, so a screen reader announces it', async () => {
  const router = await renderSite()

  await act(() => router.navigate(toSkill))

  const title = await screen.findByRole('heading', { name: SKILL_TITLE })

  expect(document.activeElement).toBe(title)
  expect(title.getAttribute('tabindex')).toBe('-1')
})

test('a link to a section focuses that section, so the next Tab continues from there', async () => {
  const router = await renderSite()

  await act(() => router.navigate(toSkill))
  await screen.findByRole('heading', { name: SKILL_TITLE })
  await act(() => router.navigate({ to: '/', hash: 'skills' }))
  await screen.findByRole('heading', { name: SECTION_TITLE })

  expect(document.activeElement?.id).toBe('skills')
})
