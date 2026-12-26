import { afterEach, expect, test } from 'bun:test'

import { cleanup, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'

import type { FeaturedShowcase, SideView } from '../showcase.types'
import { FeaturedShowcases } from './featured-showcases'

const picture = (file: string): SideView => ({
  kind: 'image',
  src: `/showcase/${file}.webp`,
  srcSet: null,
  size: { width: 1280, height: 800 },
})

const example = (name: string, title: string): FeaturedShowcase => ({
  name,
  icon: null,
  showcase: {
    slug: 'tela',
    title,
    prompt: `Refaça: ${title}.`,
    caption: null,
    before: picture(`${name}/antes`),
    after: picture(`${name}/depois`),
  },
})

const EXAMPLES = [example('nelcota-forms', 'Cadastro'), example('nelcota-focus', 'Menu')]

afterEach(cleanup)

test('one tab per skill, moved with the arrows, changes the request and the pictures', async () => {
  const user = userEvent.setup()

  render(<FeaturedShowcases examples={EXAMPLES} />)

  expect(screen.getByRole('tabpanel', { name: 'forms' }).textContent).toContain(
    'Refaça: Cadastro.',
  )

  await user.click(screen.getByRole('tab', { name: 'forms' }))
  await user.keyboard('{ArrowRight}')

  expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'focus' }))
  expect(screen.getByRole('tabpanel', { name: 'focus' }).textContent).toContain('Refaça: Menu.')
})

test('the switch flips the result in place, and the choice holds on the next tab', async () => {
  const user = userEvent.setup()

  render(<FeaturedShowcases examples={EXAMPLES} />)

  expect(screen.getByRole('img', { name: 'Resultado sem a skill: Cadastro' })).toBeDefined()

  await user.click(screen.getByRole('button', { name: 'Com a skill' }))

  expect(screen.getByRole('img', { name: 'Resultado com a skill: Cadastro' })).toBeDefined()
  expect(screen.queryByRole('img', { name: 'Resultado sem a skill: Cadastro' })).toBeNull()

  await user.click(screen.getByRole('tab', { name: 'focus' }))

  expect(screen.getByRole('img', { name: 'Resultado com a skill: Menu' })).toBeDefined()
})

test('without examples the section renders nothing', () => {
  const { container } = render(<FeaturedShowcases examples={[]} />)

  expect(container.innerHTML).toBe('')
})
