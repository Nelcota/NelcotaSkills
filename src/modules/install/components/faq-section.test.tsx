import { afterEach, expect, test } from 'bun:test'

import { cleanup, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'

import { FaqSection } from './faq-section'

afterEach(cleanup)

test('the first question comes answered, and a click answers another in its place', async () => {
  const user = userEvent.setup()

  render(<FaqSection />)

  expect(screen.getByRole('tabpanel', { name: 'O que é uma skill?' })).toBeDefined()

  await user.click(screen.getByRole('tab', { name: 'Preciso saber programar?' }))

  expect(screen.getAllByRole('tabpanel')).toHaveLength(1)
  expect(screen.getByRole('tabpanel', { name: 'Preciso saber programar?' })).toBeDefined()
})

test('the arrows go through the questions, and the last one leads back to the first', async () => {
  const user = userEvent.setup()

  render(<FaqSection />)

  await user.tab()
  await user.keyboard('{ArrowDown}')

  expect(document.activeElement).toBe(
    screen.getByRole('tab', { name: 'Preciso saber programar?', selected: true }),
  )

  await user.keyboard('{End}{ArrowDown}')

  expect(document.activeElement).toBe(
    screen.getByRole('tab', { name: 'O que é uma skill?', selected: true }),
  )
})
