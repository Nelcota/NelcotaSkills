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

import { DoorLink } from './door-link'
import { SkillSearch } from './skill-search'

const openAt = async (address: string) => {
  const root = createRootRoute()
  const library = createRoute({
    getParentRoute: () => root,
    path: '/minhas-skills',
    component: () => (
      <>
        <SkillSearch onDone={() => undefined} />

        <DoorLink
          to="/minhas-skills"
          className=""
        >
          {t('app.mySkills')}
        </DoorLink>
      </>
    ),
  })
  const router = createRouter({
    routeTree: root.addChildren([library]),
    history: createMemoryHistory({ initialEntries: [address] }),
  })

  render(<RouterProvider router={router} />)
  await screen.findByRole('link', { name: t('app.mySkills') })

  return router
}

afterEach(cleanup)

test('a shortcut to the open page does not say it is the current one', async () => {
  await openAt('/minhas-skills')

  const link = screen.getByRole('link', { name: t('app.mySkills') })

  expect(link.getAttribute('href')).toBe('/minhas-skills')
  expect(link.getAttribute('aria-current')).toBeNull()
})

test('the search shows what the address asks for, coming back to it too', async () => {
  const router = await openAt('/minhas-skills?busca=form')

  const field = screen.getByRole<HTMLInputElement>('searchbox')

  expect(field.value).toBe('form')

  await act(() => router.navigate({ to: '/minhas-skills', search: {} }))
  expect(field.value).toBe('')

  await act(async () => {
    router.history.back()
    await router.load()
  })
  expect(field.value).toBe('form')
})
