import { afterEach, beforeEach, expect, test } from 'bun:test'

import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { cleanup, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'

import { backend } from '#shared/backend'
import { t } from '#shared/i18n'

import { BillingPage } from './billing-page'
import { CancelPage } from './cancel-page'

const CARD = { number: '4242 4242 4242 4242', expiry: '12/40', securityCode: '123' }

const openCancel = async () => {
  const root = createRootRoute()
  const cancel = createRoute({
    getParentRoute: () => root,
    path: '/assinatura/cancelar',
    component: CancelPage,
  })
  const billing = createRoute({
    getParentRoute: () => root,
    path: '/assinatura',
    component: () => <BillingPage skills={[]} />,
  })
  const router = createRouter({
    routeTree: root.addChildren([cancel, billing]),
    history: createMemoryHistory({ initialEntries: ['/assinatura/cancelar'] }),
  })

  render(<RouterProvider router={router} />)
  await screen.findByRole('heading', { level: 1, name: t('billing.cancelTitle') })
}

const statusOf = () => backend.readSession()?.subscription?.status

beforeEach(async () => {
  // A new person each time: the demo remembers the accounts until the page reloads.
  await backend.account.confirmEmail({
    email: `${crypto.randomUUID()}@exemplo.com`,
    password: 'uma frase longa',
    code: '123456',
  })
  await backend.billing.payWithCard({
    order: { plan: 'monthly', name: 'Ana', document: '52998224725', couponCode: null },
    card: CARD,
  })
})

afterEach(async () => {
  cleanup()
  await backend.account.signOut()
})

test('stopping the renewal is the choice at first, and keeps the paid period', async () => {
  const user = userEvent.setup()

  await openCancel()

  const stop = screen.getByRole<HTMLInputElement>('radio', { name: t('billing.stopRenewing') })

  expect(stop.checked).toBe(true)

  await user.click(screen.getByRole('button', { name: t('billing.cancel') }))

  expect(await screen.findByText(t('billing.canceledTitle'))).toBeDefined()
  expect(statusOf()).toBe('canceled')
  expect(screen.getByRole('button', { name: t('billing.renew') })).toBeDefined()
})

test('giving up says the skills stop today, and gives the money back', async () => {
  const user = userEvent.setup()

  await openCancel()
  await user.click(screen.getByRole('radio', { name: t('billing.refundOption') }))

  expect(screen.getByText(t('billing.paidToday'))).toBeDefined()

  await user.click(screen.getByRole('button', { name: t('billing.giveUp') }))

  expect(await screen.findByText(t('billing.statusEnded'))).toBeDefined()
  expect(statusOf()).toBe('ended')
  expect(backend.readSession()?.receipts[0]?.refundedOn).not.toBeNull()
})
