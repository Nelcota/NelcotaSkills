import { afterEach, expect, test } from 'bun:test'

import { cleanup, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'

import { t } from '#shared/i18n'

import { TwoStepsRow } from './two-steps-row'

const WAIT = { timeout: 3000 }

const ACCOUNT = { email: 'ana@exemplo.com', name: 'Ana', document: null, hasPassword: true }

afterEach(cleanup)

test('a short or wrong code is refused, and the right one gives the codes to keep', async () => {
  const user = userEvent.setup()

  render(<TwoStepsRow account={ACCOUNT} />)
  await user.click(screen.getByRole('button', { name: t('settings.twoStepsStart') }))

  const block = screen.getByRole('group', { name: t('settings.proveTwoStepsOn') })

  expect(document.activeElement).toBe(block)

  await user.type(screen.getByLabelText(t('settings.yourPassword')), 'minhasenha1')
  await user.click(screen.getByRole('button', { name: t('settings.continue') }))

  const field = await screen.findByLabelText(t('settings.twoStepsCode'), undefined, WAIT)
  const confirm = screen.getByRole('button', { name: t('settings.confirm') })

  await user.type(field, '12a3')
  await user.click(confirm)

  expect(screen.getByRole('alert').textContent).toContain(t('settings.codeMissing'))

  await user.clear(field)
  await user.type(field, '000000')
  await user.click(confirm)

  expect(await screen.findByText(t('settings.codeWrong'), { exact: false }, WAIT)).toBeDefined()

  await user.clear(field)
  await user.type(field, '482915')
  await user.click(screen.getByRole('button', { name: t('settings.confirm') }))
  await screen.findByText(t('settings.recoveryTitle'), undefined, WAIT)

  expect(screen.getAllByRole('listitem')).toHaveLength(8)
})

test('closing gives the focus back to the button that opened it', async () => {
  const user = userEvent.setup()

  render(<TwoStepsRow account={{ ...ACCOUNT, hasTwoSteps: true }} />)
  await user.click(screen.getByRole('button', { name: t('settings.twoStepsStop') }))

  expect(screen.getByText(t('settings.proveTwoStepsOff'))).toBeDefined()

  await user.click(screen.getByRole('button', { name: t('ui.cancel') }))

  expect(document.activeElement).toBe(
    screen.getByRole('button', { name: t('settings.twoStepsStop') }),
  )
})
