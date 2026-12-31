import { afterEach, beforeEach, expect, test } from 'bun:test'

import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'

import { backend } from '#shared/backend'
import { t } from '#shared/i18n'

import type { ReceiptSearch } from '../receipts.types'
import { ReceiptsPage } from './receipts-page'

const ORDER = {
  plan: 'monthly',
  name: 'Ana',
  document: '12345678909',
  couponCode: null,
} as const
const CARD = { number: '4242424242424242', expiry: '12/30', securityCode: '123' }

const open = (address: string) => {
  const root = createRootRoute()
  const page = createRoute({
    getParentRoute: () => root,
    path: '/assinatura/recibos',
    validateSearch: (search): ReceiptSearch => search,
    component: () => <ReceiptsPage search={page.useSearch()} />,
  })
  const router = createRouter({
    routeTree: root.addChildren([page]),
    history: createMemoryHistory({ initialEntries: [address] }),
  })

  render(<RouterProvider router={router} />)

  return router
}

beforeEach(async () => {
  await backend.account.signInWithGoogle()
  await backend.billing.payWithCard({ order: ORDER, card: CARD })
})

afterEach(async () => {
  cleanup()
  await backend.account.signOut()
})

test('a filter in the address is kept, and clearing it brings the receipt back', async () => {
  const user = userEvent.setup()
  const router = open('/assinatura/recibos?forma=pix')

  await user.click(await screen.findByRole('button', { name: t('billing.clearFilters') }))

  expect(await screen.findByRole('button', { name: t('billing.spreadsheet') })).toBeDefined()
  expect(router.state.location.search).toEqual({})
})

test('a month chosen in the calendar becomes the period of the list', async () => {
  const user = userEvent.setup()
  const router = open('/assinatura/recibos')

  await user.click(await screen.findByRole('button', { name: /escolher o mês/ }))

  const [month] = screen.getAllByRole('button', { current: true })

  if (month === undefined) throw new Error('no month is the current one')

  await user.click(month)

  expect(JSON.stringify(router.state.location.search)).toMatch(/"de":"\d{4}-\d\d-01"/)
  expect(await screen.findByText(/^\d+ recibos? em [a-zç]+ de/)).toBeDefined()
})

test('one day is a choice by itself, and in a period the second one ends it', async () => {
  const user = userEvent.setup()
  const router = open('/assinatura/recibos')
  const paid = await screen.findByRole('button', { name: /, pago$/ })
  const day = paid.dataset['day'] ?? ''

  await user.click(paid)
  await screen.findByText(/^\d+ recibos? em \d/)

  expect(router.state.location.search).toEqual({ de: day, ate: day })

  const other = screen
    .getAllByRole('button')
    .find((button) => button.dataset['day'] !== undefined && button.dataset['day'] !== day)

  if (other === undefined) throw new Error('the month has a single day')

  await user.click(screen.getByRole('radio', { name: t('billing.range') }))
  await user.click(paid)
  await user.click(other)

  const [from, to] = [day, other.dataset['day'] ?? ''].toSorted()

  await waitFor(() => {
    expect(router.state.location.search).toEqual({ de: from, ate: to })
  })
})

test('a typed day answers once it is whole, and one that does not exist is said so', async () => {
  const user = userEvent.setup()
  const router = open('/assinatura/recibos')
  const field = await screen.findByLabelText(t('calendar.day'))

  await user.clear(field)
  await user.type(field, '31022020')

  expect(screen.getByRole('alert').textContent).toBe(t('calendar.dayWrong'))
  expect(router.state.location.search).toEqual({})

  await user.clear(field)
  await user.type(field, '05032020')

  await waitFor(() => {
    expect(router.state.location.search.de).toBe('2020-03-05')
  })
})
