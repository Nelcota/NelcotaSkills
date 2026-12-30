import { afterEach, expect, test } from 'bun:test'

import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'

import type { SkillView } from '#modules/skill'
import { t } from '#shared/i18n'

import { SkillsSection } from './skills-section'

const buildSkill = (order: number, title: string): SkillView => ({
  name: `skill-${order}`,
  order,
  title,
  line: `O que ${title} faz.`,
  use: '',
  isFree: false,
  labels: { before: 'Antes', after: 'Depois da skill' },
  captions: { before: `${title} com defeito`, after: `${title} sem defeito` },
  result: `${title} de 3 para 0`,
  badge: null,
  changes: [],
  asks: [],
  does: [],
  icon: null,
  category: null,
  news: null,
  before: { kind: 'image', src: `/${order}-antes.webp`, srcSet: null, size: null },
  after: { kind: 'image', src: `/${order}-depois.webp`, srcSet: null, size: null },
})

const SKILLS = [buildSkill(1, 'Texto'), buildSkill(2, 'Menu'), buildSkill(3, 'Lista')]

const WIDTH = 400

const renderSection = async () => {
  const root = createRootRoute({ component: () => <SkillsSection skills={SKILLS} /> })
  const router = createRouter({
    routeTree: root,
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })

  render(<RouterProvider router={router} />)

  return screen.findByRole('slider')
}

/** How much of the picture the side after covers, from the left edge, in percent. */
const coveredByAfter = (title: string) => {
  const { clipPath } = screen.getByRole('img', { name: `${title}: Depois da skill` }).style

  return 100 - Number(/inset\(0 (?<right>[\d.]+)%/.exec(clipPath)?.groups?.['right'])
}

/** The box the pointer is dragged over, given a real width: the test DOM lays nothing out. */
const findStage = () => {
  const stage = document.querySelector<HTMLElement>('.touch-pan-y')

  if (stage === null) throw new Error('The comparison has no stage')

  stage.getBoundingClientRect = () => new DOMRect(0, 0, WIDTH, 225)
  stage.setPointerCapture = () => undefined

  return stage
}

afterEach(cleanup)

test('dragging to the right uncovers the side after, and to the left the side before', async () => {
  await renderSection()

  const stage = findStage()

  fireEvent.pointerDown(stage, { button: 0, pointerId: 1, clientX: 200 })
  fireEvent.pointerMove(stage, { pointerId: 1, clientX: 360 })

  expect(coveredByAfter('Menu')).toBe(90)
  expect(screen.getByText('Menu de 3 para 0')).toBeDefined()

  fireEvent.pointerMove(stage, { pointerId: 1, clientX: -30 })

  expect(coveredByAfter('Menu')).toBe(0)

  fireEvent.pointerUp(stage, { pointerId: 1, clientX: 0 })
  fireEvent.pointerMove(stage, { pointerId: 1, clientX: 360 })

  expect(coveredByAfter('Menu')).toBe(0)
})

test('the arrow keys move the handle in the same direction', async () => {
  const slider = await renderSection()

  fireEvent.keyDown(slider, { key: 'Home' })

  expect(coveredByAfter('Menu')).toBe(0)

  fireEvent.keyDown(slider, { key: 'ArrowRight' })

  expect(coveredByAfter('Menu')).toBe(5)

  fireEvent.keyDown(slider, { key: 'End' })

  expect(coveredByAfter('Menu')).toBe(100)
})

test('the arrows and the cards choose the skill, and it goes around', async () => {
  const user = userEvent.setup()

  await renderSection()
  await user.click(screen.getByRole('button', { name: t('home.skillBefore') }))

  expect(await screen.findByText('Texto de 3 para 0')).toBeDefined()

  await user.click(screen.getByRole('button', { name: t('home.skillBefore') }))

  expect(await screen.findByText('Lista de 3 para 0')).toBeDefined()

  await user.click(screen.getByRole('button', { name: 'Menu' }))

  expect(await screen.findByText('Menu de 3 para 0')).toBeDefined()
})
