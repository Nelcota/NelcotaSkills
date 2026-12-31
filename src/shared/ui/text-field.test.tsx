import { afterEach, expect, test } from 'bun:test'

import { cleanup, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { renderToString } from 'react-dom/server'

import { t } from '#shared/i18n'

import { TextField } from './text-field'

const Form = () => {
  const [email, setEmail] = useState('')

  return (
    <>
      <TextField
        id="email"
        label={t('account.email')}
        value={email}
        onChange={setEmail}
      />

      <output>{email}</output>
    </>
  )
}

afterEach(cleanup)

test('what was typed before the page was ready is not lost', () => {
  const container = document.createElement('div')

  container.innerHTML = renderToString(<Form />)
  document.body.append(container)
  screen.getByLabelText<HTMLInputElement>('E-mail').value = 'ana@exemplo.com'

  render(<Form />, { container, hydrate: true })

  expect(screen.getByRole('status').textContent).toBe('ana@exemplo.com')
  expect(screen.getByLabelText<HTMLInputElement>('E-mail').value).toBe('ana@exemplo.com')

  container.remove()
})
