import { afterEach, expect, test } from 'bun:test'

import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { cleanup, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'

import type { SkillView } from '../skill.types'
import { SkillPage } from './skill-page'

const buildSkill = (order: number, title: string, isFree: boolean): SkillView => ({
  name: `skill-${order}`,
  order,
  title,
  line: `O que ${title} faz.`,
  use: '',
  isFree,
  labels: { before: 'Antes', after: 'Depois da skill' },
  captions: { before: '', after: '' },
  result: 'De 6 para 0 problemas',
  badge: null,
  changes: Array.from({ length: 6 }, (_, index) => ({
    item: `Mudança ${index + 1}`,
    before: 'Ruim',
    after: 'Bom',
  })),
  asks: ['Pedido geral', 'Pedido um', 'Pedido dois'],
  does: [],
  icon: null,
  category: 'Visual',
  news: null,
  before: { kind: 'image', src: `/${order}-antes.webp`, srcSet: null, size: null },
  after: { kind: 'code', html: '<p>arquivo.ts</p><pre><code>ok</code></pre>' },
})

const SKILLS = [buildSkill(1, 'Texto', true), buildSkill(2, 'Menu', false)]

const renderPage = async () => {
  const root = createRootRoute()
  const page = createRoute({
    getParentRoute: () => root,
    path: '/skills/$name',
    component: () => (
      <SkillPage
        skills={SKILLS}
        name={page.useParams().name}
      />
    ),
  })
  const router = createRouter({
    routeTree: root.addChildren([page]),
    history: createMemoryHistory({ initialEntries: ['/skills/skill-1'] }),
  })

  render(<RouterProvider router={router} />)
  await screen.findByRole('heading', { level: 1, name: 'O que Texto faz.' })

  return router
}

afterEach(cleanup)

test('the example opens on the side after and changes only on a click', async () => {
  const user = userEvent.setup()

  await renderPage()

  const before = screen.getByRole('button', { name: 'Antes' })
  const after = screen.getByRole('button', { name: 'Depois da skill' })

  expect(after.getAttribute('aria-pressed')).toBe('true')

  await user.click(before)

  expect(before.getAttribute('aria-pressed')).toBe('true')
  expect(after.getAttribute('aria-pressed')).toBe('false')
})

test('the arrows change the skill and the address together', async () => {
  const user = userEvent.setup()
  const router = await renderPage()

  expect(screen.getAllByRole('link', { name: 'Instalar' })).toHaveLength(2)

  await user.click(screen.getByRole('button', { name: 'Próxima skill: Menu' }))

  await screen.findByRole('heading', { level: 1, name: 'O que Menu faz.' })

  expect(router.state.location.pathname).toBe('/skills/skill-2')
  expect(screen.queryByRole('link', { name: 'Instalar' })).toBeNull()
  expect(screen.getByText('Skill 2 de 2')).toBeDefined()
})

test('the table shows the other changes on request', async () => {
  const user = userEvent.setup()

  await renderPage()

  expect(screen.queryByText('Mudança 6')).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Ver os outros 2' }))

  expect(screen.getByText('Mudança 6')).toBeDefined()
  expect(screen.getByRole('button', { name: 'Mostrar menos' })).toBeDefined()
})
