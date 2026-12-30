import { afterEach, expect, test } from 'bun:test'

import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { act, cleanup, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'

import type { DemoMail } from '#shared/backend'
import { t } from '#shared/i18n'

import { InboxPage } from './inbox-page'

const mailOf = (part: Partial<DemoMail>): DemoMail => ({
  id: '1',
  kind: 'confirm-account',
  to: 'ana@exemplo.com',
  sentOn: '2026-12-28',
  secret: null,
  reference: null,
  ticket: null,
  change: null,
  news: null,
  ...part,
})

/** Another tab of the demo saved this: the store reads it from the event. */
const receive = (mails: DemoMail[]) => {
  const newValue = JSON.stringify({ session: null, accounts: {}, pending: null, mails })

  act(() => {
    window.dispatchEvent(new StorageEvent('storage', { key: 'nelcota-demo', newValue }))
  })
}

afterEach(() => {
  receive([])
  cleanup()
})

test('messages show up as they arrive, and a used link has no button', async () => {
  const router = createRouter({
    routeTree: createRootRoute({ component: InboxPage }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  const user = userEvent.setup()

  render(<RouterProvider router={router} />)

  await screen.findByRole('heading', { level: 1 })
  receive([])

  expect(await screen.findByText(t('inbox.empty'))).toBeDefined()

  receive([
    mailOf({ id: '3', secret: '482913' }),
    mailOf({ id: '2', kind: 'sign-in-link', secret: 'um-token' }),
    mailOf({ id: '1', kind: 'new-password-link' }),
  ])

  expect(screen.getByText('482 913')).toBeDefined()

  await user.click(screen.getByRole('button', { name: new RegExp(t('inbox.signInSubject')) }))

  // The header has a link with the same words.
  const links = screen.getAllByRole('link', { name: t('inbox.signInAction') })

  expect(links.at(-1)?.getAttribute('href')).toBe('/link?codigo=um-token')

  await user.click(screen.getByRole('button', { name: new RegExp(t('inbox.passwordTitle')) }))

  expect(screen.getByText(t('inbox.linkUsed'))).toBeDefined()
  expect(screen.queryByRole('link', { name: t('inbox.passwordAction') })).toBeNull()
})

test('the news of a skill say how to stop them, and a change in the security does not', async () => {
  const router = createRouter({
    routeTree: createRootRoute({ component: InboxPage }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })

  render(<RouterProvider router={router} />)
  await screen.findByRole('heading', { level: 1 })

  receive([
    mailOf({
      kind: 'skill-news',
      news: {
        name: 'nelcota-chaos',
        skill: 'Aguenta dados reais',
        title: 'Novo',
        text: 'Mudou.',
      },
    }),
  ])

  expect(await screen.findByRole('link', { name: t('inbox.wayOut') })).toBeDefined()

  receive([mailOf({ id: '2', kind: 'security-change', change: 'two-steps-off' })])

  expect(await screen.findByRole('heading', { name: t('inbox.twoStepsOff') })).toBeDefined()
  expect(screen.queryByRole('link', { name: t('inbox.wayOut') })).toBeNull()
})
