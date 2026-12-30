import { expect, test } from 'bun:test'

import type { DemoMail, Session } from '#shared/backend'

import { subjectOf } from './inbox.service'

const SESSION: Session = {
  account: { email: 'ana@exemplo.com', name: 'Ana', document: null, hasPassword: true },
  subscription: null,
  receipts: [
    {
      id: '2026-000128',
      paidOn: '2026-12-28',
      plan: 'monthly',
      total: 9990,
      discount: null,
      method: { kind: 'pix' },
      refundedOn: null,
      periodEndsOn: '2027-01-27',
      nextChargeOn: '2027-01-28',
    },
  ],
  devices: [],
}

const mailOf = (part: Partial<DemoMail>): DemoMail => ({
  id: '1',
  kind: 'receipt',
  to: 'ana@exemplo.com',
  sentOn: '2026-12-28',
  secret: null,
  reference: null,
  ticket: null,
  change: null,
  news: null,
  ...part,
})

test('the subject carries the code or the amount', () => {
  expect(subjectOf(mailOf({ kind: 'confirm-account', secret: '482913' }), null)).toBe(
    'Seu código é 482 913',
  )
  expect(subjectOf(mailOf({ reference: '2026-000128' }), SESSION)).toBe(
    'Pagamento confirmado: R$\u00A099,90',
  )
})

test('after signing out, the subject does without what only the account knows', () => {
  expect(subjectOf(mailOf({ reference: '2026-000128' }), null)).toBe('Pagamento confirmado')
  expect(subjectOf(mailOf({ kind: 'renewal-notice' }), null)).toBe('Sua assinatura vai renovar')
})
