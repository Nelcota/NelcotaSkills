import { afterEach, expect, test } from 'bun:test'

import { cleanup, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'

import { listFreeSkills } from '../free.service'
import { InstallSteps } from './install-steps'

const COMMAND = 'npx skills add Nelcota/NelcotaSkills --skill nelcota-contrast'

const renderSteps = () => {
  const [skill] = listFreeSkills([
    { name: 'nelcota-contrast', title: 'Texto legível', result: 'De 8 para 0', isFree: true },
  ])

  if (skill === undefined) throw new Error('The contrast skill has no guide')

  render(<InstallSteps skill={skill} />)
}

afterEach(cleanup)

const step = () => document.querySelector('[aria-current="step"]')?.textContent ?? ''

test('copying lights the next step, and each way copies its own text', async () => {
  const user = userEvent.setup()

  renderSteps()

  expect(step()).toStartWith('Copie e cole')

  await user.click(screen.getByRole('button', { name: 'Copiar mensagem' }))

  expect(await navigator.clipboard.readText()).toBe(
    `Rode ${COMMAND} -y e me diga quando terminar.`,
  )
  expect(step()).toStartWith('Teste')

  await user.click(screen.getByRole('button', { name: 'Copiar pedido' }))

  expect(await navigator.clipboard.readText()).toStartWith('Confira se dá para ler')

  await user.click(screen.getByRole('radio', { name: 'Comando' }))
  await user.click(screen.getByRole('button', { name: 'Copiar comando' }))

  expect(await navigator.clipboard.readText()).toBe(COMMAND)
  expect(
    screen.getByText('Abra o terminal na pasta do projeto, cole e aperte Enter.'),
  ).toBeDefined()
})

test('a browser that refuses to copy leaves the text selected', async () => {
  const user = userEvent.setup()

  renderSteps()
  navigator.clipboard.writeText = () => Promise.reject(new Error('refused'))
  await user.click(screen.getByRole('button', { name: 'Copiar mensagem' }))

  expect(screen.getByRole('alert').textContent).toContain('O navegador não deixou copiar')
  expect(globalThis.getSelection()?.toString()).toContain(COMMAND)
})
