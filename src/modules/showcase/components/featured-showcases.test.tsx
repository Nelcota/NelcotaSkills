import { afterEach, expect, test } from 'bun:test'

import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'

import type { MediaSize } from '#contract'

import type { FeaturedShowcase, SideView } from '../showcase.types'
import { FeaturedShowcases } from './featured-showcases'

const WIDE = { width: 1280, height: 800 }

const PHONE = { width: 390, height: 844 }

const picture = (file: string, size: MediaSize): SideView => ({
  kind: 'image',
  src: `/showcase/${file}.webp`,
  srcSet: null,
  size,
})

const example = (name: string, title: string, size: MediaSize): FeaturedShowcase => ({
  name,
  icon: null,
  showcase: {
    slug: 'tela',
    title,
    prompt: `Refaça: ${title}.`,
    caption: null,
    before: picture(`${name}/antes`, size),
    after: picture(`${name}/depois`, size),
  },
})

const EXAMPLES = [
  example('nelcota-forms', 'Cadastro', WIDE),
  example('nelcota-focus', 'Menu', PHONE),
]

const renderExamples = async (examples: FeaturedShowcase[]) => {
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => <FeaturedShowcases examples={examples} />,
    }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })

  const view = render(<RouterProvider router={router} />)
  await waitFor(() => expect(router.state.status).toBe('idle'))

  return view
}

afterEach(cleanup)

test('one tab per skill, moved with the arrows, changes the request and the pictures', async () => {
  const user = userEvent.setup()

  await renderExamples(EXAMPLES)

  expect(screen.getByRole('tabpanel', { name: 'forms' }).textContent).toContain(
    'Refaça: Cadastro.',
  )

  await user.click(screen.getByRole('tab', { name: 'forms' }))
  await user.keyboard('{ArrowRight}')

  expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'focus' }))
  expect(screen.getByRole('tabpanel', { name: 'focus' }).textContent).toContain('Refaça: Menu.')
})

test('wide pictures share a slider, and phone screens stand side by side', async () => {
  const user = userEvent.setup()

  await renderExamples(EXAMPLES)

  const slider = screen.getByRole('slider', { name: 'Quanto mostrar do resultado sem a skill' })

  fireEvent.change(slider, { target: { value: '20' } })

  expect(
    screen.getByRole('img', { name: 'Resultado sem a skill: Cadastro' }).style.clipPath,
  ).toBe('inset(0 80% 0 0)')

  await user.click(screen.getByRole('tab', { name: 'focus' }))

  expect(screen.queryByRole('slider')).toBeNull()
  expect(screen.getByRole('img', { name: 'Resultado sem a skill: Menu' })).toBeDefined()
  expect(screen.getByRole('img', { name: 'Resultado com a skill: Menu' })).toBeDefined()
  expect(screen.getByRole('link', { name: 'Abrir a página' }).getAttribute('href')).toBe(
    '/skills/nelcota-focus',
  )
})

test('without examples there is no section', async () => {
  await renderExamples([])

  expect(screen.queryByRole('region')).toBeNull()
  expect(screen.queryByRole('tablist')).toBeNull()
})
