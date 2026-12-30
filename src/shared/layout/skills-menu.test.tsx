import { afterEach, expect, test } from 'bun:test'

import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { cleanup, render, screen, within } from '@testing-library/react'

import { type MenuSkill, SkillsMenu } from './skills-menu'

const skill = (title: string, category: string, isFree: boolean): MenuSkill => ({
  name: title.toLowerCase(),
  title,
  icon: 'contrast',
  category,
  isFree,
})

const SKILLS = [
  skill('Legivel', 'Visual', true),
  skill('Voltar', 'Interação', false),
  skill('Alinhado', 'Visual', false),
]

afterEach(cleanup)

test('the menu puts each skill under its subject and says which are free', async () => {
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <SkillsMenu
          skills={SKILLS}
          className=""
        />
      ),
    }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })

  render(<RouterProvider router={router} />)

  const [visual] = await screen.findAllByRole('heading', { name: 'Visual', hidden: true })
  const group = visual?.closest('section')

  if (group === null || group === undefined) throw new Error('no group')

  const links = within(group).getAllByRole('link', { hidden: true })

  expect(links.map((link) => link.getAttribute('href'))).toEqual([
    '/skills/legivel',
    '/skills/alinhado',
  ])
  expect(links[0]?.textContent).toContain('Grátis')
  expect(links[1]?.textContent).not.toContain('Grátis')
})
