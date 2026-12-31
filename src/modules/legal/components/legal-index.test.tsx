import { afterEach, expect, test } from 'bun:test'

import { cleanup, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'

import { t } from '#shared/i18n'

import { REFUND } from '../refund.service'
import { LegalIndex } from './legal-index'

afterEach(cleanup)

test('the index opens on its button, marks the section being read and closes on a choice', async () => {
  const user = userEvent.setup()

  render(
    <LegalIndex
      sections={REFUND.sections}
      current="exemplos"
    />,
  )

  const button = screen.getByRole('button', { name: t('legal.onThisPage') })

  await user.click(button)

  expect(button.getAttribute('aria-expanded')).toBe('true')

  const link = screen.getByRole('link', { current: true })

  expect(link.textContent).toBe(t('legal.casesTitle'))

  await user.click(link)

  expect(button.getAttribute('aria-expanded')).toBe('false')
})
