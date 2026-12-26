import { afterEach, expect, test } from 'bun:test'

import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'

import type { InstallStory, SkillSummary } from '../catalog.types'
import { HowTo } from './how-to'

const WRITER: SkillSummary = {
  name: 'email-writer',
  description: 'Escreve cobranças.',
  headline: null,
  summary: null,
  tagline: null,
  category: 'Textos',
  icon: 'document',
  isFeatured: true,
  showcaseCount: 1,
  fileCount: 2,
  size: 15,
}

const STORY: InstallStory = {
  name: 'email-writer',
  prompt: 'Cobre a fatura do cliente.',
  audit: null,
}

const renderHowTo = async (story: InstallStory | null) => {
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <HowTo
          skills={[WRITER]}
          story={story}
        />
      ),
    }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })

  render(<RouterProvider router={router} />)
  await waitFor(() => expect(router.state.status).toBe('idle'))
}

afterEach(cleanup)

test('the three steps are told with the same skill', async () => {
  await renderHowTo(STORY)

  expect(
    screen.getAllByRole('heading', { level: 3 }).map((title) => title.textContent),
  ).toEqual(['Escolha uma skill', 'Rode o comando', 'Peça como sempre'])
  expect(screen.getByText('Cobre a fatura do cliente.')).toBeDefined()
  expect(screen.getByText('Usando email-writer')).toBeDefined()
  expect(screen.getByRole('link', { name: 'Escolher uma skill' }).getAttribute('href')).toBe(
    '/#skills',
  )
})

test('its command can be copied', async () => {
  const user = userEvent.setup()

  await renderHowTo(STORY)
  await user.click(screen.getByRole('button', { name: 'Copiar comando' }))

  expect(await navigator.clipboard.readText()).toBe(
    'npx skills add Nelcota/NelcotaSkills --skill email-writer',
  )
  expect(await screen.findByRole('button', { name: 'Copiado' })).toBeDefined()
})

test('with an empty catalog there is no skill to tell the steps with', async () => {
  await renderHowTo(null)

  expect(screen.queryByRole('heading')).toBeNull()
})
