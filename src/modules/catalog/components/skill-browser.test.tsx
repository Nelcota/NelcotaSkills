import { afterEach, expect, test } from 'bun:test'

import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'

import { catalogSearchSchema } from '../catalog.schema'
import type { SkillSummary } from '../catalog.types'
import { SkillBrowser } from './skill-browser'

const WRITER: SkillSummary = {
  name: 'email-writer',
  description: 'Escreve cobranças.',
  headline: null,
  summary: null,
  category: 'Textos',
  showcaseCount: 1,
}

const DESIGNER: SkillSummary = {
  name: 'ui-designer',
  description: 'Refina telas.',
  headline: null,
  summary: null,
  category: 'Visual',
  showcaseCount: 0,
}

const SKILLS = [WRITER, DESIGNER]

const makeMany = (count: number): SkillSummary[] => {
  return Array.from({ length: count }, (_, index) => ({
    ...WRITER,
    name: `skill-${index + 1}`,
  }))
}

const renderBrowser = async (skills: SkillSummary[], address = '/') => {
  const rootRoute = createRootRoute()
  const homeRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    validateSearch: catalogSearchSchema,
    component: () => <SkillBrowser skills={skills} />,
  })
  const skillRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/skills/$name',
    component: () => <h1>{skillRoute.useParams().name}</h1>,
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren([homeRoute, skillRoute]),
    history: createMemoryHistory({ initialEntries: [address] }),
  })

  render(<RouterProvider router={router} />)
  await waitFor(() => expect(router.state.status).toBe('idle'))

  return router
}

const searchBox = () => screen.getByRole<HTMLInputElement>('searchbox')

afterEach(cleanup)

test('every skill gets a card that links to its page', async () => {
  await renderBrowser(SKILLS)

  const link = screen.getByRole('link', { name: 'Abrir email-writer' })

  expect(link.getAttribute('href')).toBe('/skills/email-writer')
  expect(screen.getAllByText('Antes e depois')).toHaveLength(1)
})

test('typing filters the cards, announces the count and goes to the address', async () => {
  const user = userEvent.setup()
  const router = await renderBrowser(SKILLS)

  await user.type(searchBox(), 'telas')

  expect(await screen.findByText('1 resultado')).toBeDefined()
  expect(searchBox().value).toBe('telas')
  expect(screen.queryByRole('link', { name: 'Abrir email-writer' })).toBeNull()
  expect(screen.getByRole('link', { name: 'Abrir ui-designer' })).toBeDefined()
  await waitFor(() => expect(router.state.location.search).toEqual({ busca: 'telas' }))
})

test('a card shows the plain headline of the page, and search finds its words', async () => {
  const user = userEvent.setup()

  await renderBrowser([{ ...WRITER, headline: 'Cobranças sem rodeio.' }, DESIGNER])

  expect(screen.getByText('Cobranças sem rodeio.')).toBeDefined()
  expect(screen.queryByText('Escreve cobranças.')).toBeNull()

  await user.type(searchBox(), 'rodeio')

  expect(await screen.findByText('1 resultado')).toBeDefined()
  expect(screen.getByRole('link', { name: 'Abrir email-writer' })).toBeDefined()
})

test('a category keeps its skills, and pressing "Todas" brings the others back', async () => {
  const user = userEvent.setup()
  const router = await renderBrowser(SKILLS)

  await user.click(screen.getByRole('button', { name: 'Visual 1' }))

  expect(await screen.findByRole('button', { name: 'Visual 1', pressed: true })).toBeDefined()
  expect(screen.getAllByRole('link')).toHaveLength(1)
  expect(router.state.location.search).toEqual({ tema: 'Visual' })

  await user.click(screen.getByRole('button', { name: 'Todas 2' }))

  await waitFor(() => expect(screen.getAllByRole('link')).toHaveLength(2))
})

test('the filters survive opening a skill and coming back', async () => {
  const user = userEvent.setup()
  const router = await renderBrowser(SKILLS)

  await user.type(searchBox(), 'telas')
  await user.click(screen.getByRole('button', { name: 'Visual 1' }))
  await user.click(screen.getByRole('link', { name: 'Abrir ui-designer' }))
  await screen.findByRole('heading', { name: 'ui-designer', level: 1 })

  router.history.back()

  expect(await screen.findByRole('button', { name: 'Visual 1', pressed: true })).toBeDefined()
  expect(searchBox().value).toBe('telas')
  expect(screen.getAllByRole('link')).toHaveLength(1)
})

test('a link to a category that is gone shows every skill', async () => {
  await renderBrowser(SKILLS, '/?tema=Antiga')

  expect(screen.getAllByRole('link')).toHaveLength(2)
  expect(screen.getByRole('button', { name: 'Todas 2', pressed: true })).toBeDefined()
})

test('a long catalog shows twelve skills and keeps the links of the others in the page', async () => {
  const user = userEvent.setup()

  await renderBrowser(makeMany(14))

  expect(screen.getAllByRole('link')).toHaveLength(12)
  expect(screen.getAllByRole('link', { hidden: true })).toHaveLength(14)

  await user.click(screen.getByRole('button', { name: 'Mostrar todas as 14' }))

  await waitFor(() => expect(screen.getAllByRole('link')).toHaveLength(14))
  expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Abrir skill-13' }))
  expect(screen.queryByRole('button', { name: 'Mostrar todas as 14' })).toBeNull()
})

test('a search without matches names the category and can be cleared from the keyboard', async () => {
  const user = userEvent.setup()

  await renderBrowser(SKILLS, '/?tema=Textos')
  await user.type(searchBox(), 'nada')

  expect(await screen.findByText('Nada encontrado para “nada” em Textos')).toBeDefined()

  screen.getByRole('button', { name: 'Limpar busca' }).focus()
  await user.keyboard('{Enter}')

  await waitFor(() => expect(screen.getAllByRole('link')).toHaveLength(2))
  expect(searchBox().value).toBe('')
})

test('without categories there are no filters', async () => {
  await renderBrowser(SKILLS.map((skill) => ({ ...skill, category: null })))

  expect(screen.getByRole('searchbox')).toBeDefined()
  expect(screen.queryByRole('button')).toBeNull()
})

test('an empty catalog explains how to add the first skill', async () => {
  await renderBrowser([])

  expect(screen.getByText('Ainda não há skills publicadas')).toBeDefined()
  expect(screen.getByText('skills/minha-skill/SKILL.md')).toBeDefined()
  expect(screen.queryByRole('searchbox')).toBeNull()
})

test('a single skill gets no search box', async () => {
  await renderBrowser([WRITER])

  expect(screen.getByRole('link', { name: 'Abrir email-writer' })).toBeDefined()
  expect(screen.queryByRole('searchbox')).toBeNull()
})
