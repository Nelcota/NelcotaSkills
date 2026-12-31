import { afterEach, expect, test } from 'bun:test'

import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'

import { backend, useSession } from '#shared/backend'
import { t } from '#shared/i18n'

import type { LibrarySkill } from '../library.types'
import { Favorites } from './favorites'
import { LibraryPage } from './library-page'

const buildSkill = (
  name: string,
  title: string,
  rest: Partial<LibrarySkill>,
): LibrarySkill => ({
  name,
  title,
  use: `Para ${title}.`,
  icon: null,
  category: 'Visual',
  badge: null,
  news: null,
  isFree: false,
  asks: [`Pede ${title}`],
  labels: { before: 'Antes', after: 'Depois da skill' },
  result: 'De 8 para 0',
  does: [{ verb: 'Mede', text: 'a tela.' }],
  ...rest,
})

const SKILLS = [
  buildSkill('nelcota-contrast', 'Texto legível', { isFree: true }),
  buildSkill('nelcota-inkline', 'Nada torto', { isFree: true, badge: 'updated' }),
  buildSkill('nelcota-sidebar', 'Menu no lugar', {}),
]

const openLibrary = async (address: string) => {
  // A new person each time: the demo remembers the accounts until the page reloads.
  await backend.account.confirmEmail({
    email: `${crypto.randomUUID()}@exemplo.com`,
    password: 'uma frase longa',
    code: '123456',
  })

  const root = createRootRoute()
  const library = createRoute({
    getParentRoute: () => root,
    path: '/minhas-skills',
    validateSearch: (search): { skill?: string } => {
      return typeof search['skill'] === 'string' ? { skill: search['skill'] } : {}
    },
    component: () => (
      <LibraryPage
        skills={SKILLS}
        open={library.useSearch().skill}
      />
    ),
  })
  const router = createRouter({
    routeTree: root.addChildren([library]),
    history: createMemoryHistory({ initialEntries: [address] }),
  })

  render(<RouterProvider router={router} />)
  await screen.findByRole('heading', { level: 1, name: t('library.title') })

  return router
}

afterEach(async () => {
  cleanup()
  await backend.account.signOut()
})

test('choosing a skill opens it, puts it in the address and takes its mark away', async () => {
  const user = userEvent.setup()
  const router = await openLibrary('/minhas-skills')
  const link = screen.getByRole('link', { name: /^Nada torto/ })

  expect(within(link).getByText(t('library.updated'))).toBeDefined()

  await user.click(link)

  const title = await screen.findByRole('heading', { level: 2, name: 'Nada torto' })

  expect(router.state.location.search).toEqual({ skill: 'nelcota-inkline' })
  expect(screen.getByRole('button', { name: /^Pede Nada torto/ })).toBeDefined()
  await waitFor(() => expect(document.activeElement).toBe(title))
  await waitFor(() => expect(screen.queryByText(t('library.updated'))).toBeNull())
})

test('without a subscription a paid skill shows how to open it instead of its requests', async () => {
  await openLibrary('/minhas-skills?skill=nelcota-sidebar')

  expect(screen.getByRole('heading', { level: 2, name: 'Menu no lugar' })).toBeDefined()
  expect(screen.queryByRole('button', { name: /^Pede/ })).toBeNull()
  expect(screen.getByRole('link', { name: t('library.subscribe') }).getAttribute('href')).toBe(
    '/assinar',
  )
})

test('taking a favorite away leaves the focus on the next one, and undoing on the one back', async () => {
  const user = userEvent.setup()

  await backend.account.confirmEmail({
    email: `${crypto.randomUUID()}@exemplo.com`,
    password: 'uma frase longa',
    code: '123456',
  })

  for (const { name } of SKILLS.slice(0, 2)) await backend.library.setFavorite(name, true)

  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <Favorites
          skills={SKILLS.filter(({ name }) =>
            (useSession()?.favoriteSkills ?? []).includes(name),
          )}
          lock={null}
        />
      ),
    }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })

  render(<RouterProvider router={router} />)

  await user.click(await screen.findByRole('button', { name: /Texto legível/ }))

  screen.getAllByRole('button', { name: t('library.unfavorite') })[0]?.focus()
  await user.keyboard('{Enter}')
  await waitFor(() => {
    expect(document.activeElement?.textContent).toContain('Nada torto')
  })

  await user.click(screen.getByRole('button', { name: t('library.undo') }))
  await waitFor(() => {
    expect(document.activeElement?.getAttribute('aria-expanded')).toBe('false')
  })
})
