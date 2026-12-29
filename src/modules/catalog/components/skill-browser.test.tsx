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

import type { SkillPreview } from '#modules/showcase'

import { catalogSearchSchema } from '../catalog.schema'
import type { SkillSummary } from '../catalog.types'
import { SkillBrowser } from './skill-browser'

const WRITER: SkillSummary = {
  name: 'email-writer',
  description: 'Escreve cobranças.',
  headline: null,
  summary: null,
  tagline: null,
  category: 'Textos',
  icon: 'document',
  finding: null,
  isFeatured: false,
  showcaseCount: 1,
}

const DESIGNER: SkillSummary = {
  name: 'ui-designer',
  description: 'Refina telas.',
  headline: null,
  summary: null,
  tagline: null,
  category: 'Visual',
  icon: null,
  finding: null,
  isFeatured: false,
  showcaseCount: 0,
}

const SKILLS = [WRITER, DESIGNER]

const PREVIEWS: SkillPreview[] = [
  {
    name: 'email-writer',
    title: 'Cobrança',
    before: null,
    after: { kind: 'code', lines: [{ text: 'Oi, Ana.', isAdded: true }] },
  },
]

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
    component: () => (
      <SkillBrowser
        skills={skills}
        previews={PREVIEWS}
      />
    ),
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

const keys = () => within(screen.getByRole('list', { name: 'Skills' })).getAllByRole('button')

const card = () => within(screen.getByRole('complementary', { name: 'Skill em destaque' }))

const searchBox = () => screen.getByRole<HTMLInputElement>('searchbox')

afterEach(cleanup)

test('every skill is in the dock, and a link in the page for the build to follow', async () => {
  await renderBrowser(SKILLS)

  const link = screen.getByRole('link', { name: 'ui-designer', hidden: true })

  expect(link.getAttribute('href')).toBe('/skills/ui-designer')
  expect(keys().map((key) => key.textContent)).toEqual(['email-writer', 'ui-designer'])
})

test('typing filters the dock, announces the count and goes to the address', async () => {
  const user = userEvent.setup()
  const router = await renderBrowser(SKILLS)

  await user.type(searchBox(), 'telas')

  expect(await screen.findByText('1 resultado')).toBeDefined()
  expect(searchBox().value).toBe('telas')
  expect(screen.queryByRole('button', { name: 'email-writer' })).toBeNull()
  expect(screen.getByRole('button', { name: 'ui-designer', pressed: true })).toBeDefined()
  await waitFor(() => expect(router.state.location.search).toEqual({ busca: 'telas' }))
})

test('the card shows the plain headline of the page, and search finds its words', async () => {
  const user = userEvent.setup()

  await renderBrowser([{ ...WRITER, headline: 'Cobranças sem rodeio.' }, DESIGNER])

  expect(card().getByRole('heading', { name: 'Cobranças sem rodeio.' })).toBeDefined()

  await user.type(searchBox(), 'rodeio')

  expect(await screen.findByText('1 resultado')).toBeDefined()
  expect(screen.getByRole('button', { name: 'email-writer' })).toBeDefined()
})

test('a category keeps its skills, and pressing "Todas" brings the others back', async () => {
  const user = userEvent.setup()
  const router = await renderBrowser(SKILLS)

  await user.click(screen.getByRole('button', { name: 'Visual 1' }))

  expect(await screen.findByRole('button', { name: 'Visual 1', pressed: true })).toBeDefined()
  expect(keys()).toHaveLength(1)
  expect(router.state.location.search).toEqual({ tema: 'Visual' })

  await user.click(screen.getByRole('button', { name: 'Todas 2' }))

  await waitFor(() => expect(keys()).toHaveLength(2))
})

test('the filters survive opening a skill and coming back', async () => {
  const user = userEvent.setup()
  const router = await renderBrowser(SKILLS)

  await user.type(searchBox(), 'telas')
  await user.click(screen.getByRole('button', { name: 'Visual 1' }))
  await user.click(card().getByRole('link', { name: 'Abrir a página' }))
  await screen.findByRole('heading', { name: 'ui-designer', level: 1 })

  router.history.back()

  expect(await screen.findByRole('button', { name: 'Visual 1', pressed: true })).toBeDefined()
  expect(searchBox().value).toBe('telas')
  expect(keys()).toHaveLength(1)
})

test('a link to a category that is gone shows every skill', async () => {
  await renderBrowser(SKILLS, '/?tema=Antiga')

  expect(keys()).toHaveLength(2)
  expect(screen.getByRole('button', { name: 'Todas 2', pressed: true })).toBeDefined()
})

test('every skill of a long catalog is in the dock', async () => {
  await renderBrowser(makeMany(30))

  expect(keys()).toHaveLength(30)
})

test('picking a skill acts out what it found, and the switch puts it right', async () => {
  const user = userEvent.setup()
  const finding = {
    scene: 'align',
    item: 'O título',
    before: 'miss −4 px',
    after: '0 miss',
  } as const

  await renderBrowser([WRITER, { ...DESIGNER, finding }])

  expect(card().getByText('Oi, Ana.')).toBeDefined()

  await user.click(screen.getByRole('button', { name: 'ui-designer' }))

  const sides = within(card().getByRole('group', { name: 'Alternar entre os resultados' }))

  await user.click(sides.getByRole('button', { name: 'Sem a skill' }))

  expect(sides.getByRole('button', { name: 'Sem a skill', pressed: true })).toBeDefined()
  expect(card().getByText('O título')).toBeDefined()

  await user.click(sides.getByRole('button', { name: 'Com a skill' }))

  expect(sides.getByRole('button', { name: 'Com a skill', pressed: true })).toBeDefined()
})

test('a search without matches names the category and can be cleared from the keyboard', async () => {
  const user = userEvent.setup()

  await renderBrowser(SKILLS, '/?tema=Textos')
  await user.type(searchBox(), 'nada')

  expect(await screen.findByText('Nada encontrado para “nada” em Textos')).toBeDefined()

  screen.getByRole('button', { name: 'Limpar busca' }).focus()
  await user.keyboard('{Enter}')

  await waitFor(() => expect(keys()).toHaveLength(2))
  expect(searchBox().value).toBe('')
})

test('the card shows the featured skill, then the one pressed in the dock', async () => {
  const user = userEvent.setup()

  await renderBrowser([WRITER, { ...DESIGNER, isFeatured: true, tagline: 'Telas calmas' }])

  expect(card().getByText('Visual · Telas calmas')).toBeDefined()

  screen.getByRole('button', { name: 'email-writer', pressed: false }).focus()
  await user.keyboard('{Enter}')

  expect(screen.getByRole('button', { name: 'email-writer', pressed: true })).toBeDefined()
  expect(card().getByText('Textos')).toBeDefined()
  expect(card().getByText('Oi, Ana.')).toBeDefined()
  expect(card().getByRole('link', { name: 'Abrir a página' }).getAttribute('href')).toBe(
    '/skills/email-writer',
  )
})

test('without categories there are no filters', async () => {
  await renderBrowser(SKILLS.map((skill) => ({ ...skill, category: null })))

  expect(screen.getByRole('searchbox')).toBeDefined()
  expect(screen.queryByRole('group', { name: 'Filtrar por categoria' })).toBeNull()
  expect(screen.queryByRole('button', { name: /Todas/ })).toBeNull()
})

test('an empty catalog explains how to add the first skill', async () => {
  await renderBrowser([])

  expect(screen.getByText('Ainda não há skills publicadas')).toBeDefined()
  expect(screen.getByText('skills/minha-skill/SKILL.md')).toBeDefined()
  expect(screen.queryByRole('searchbox')).toBeNull()
})

test('a single skill gets no search box', async () => {
  await renderBrowser([WRITER])

  expect(screen.getByRole('button', { name: 'email-writer' })).toBeDefined()
  expect(screen.queryByRole('searchbox')).toBeNull()
})
