import { expect, test } from 'bun:test'

import type { Receipt, Session } from '#shared/backend'

import { toPaperFile } from './paper-file.service'
import { buildContract, buildReceipt } from './paper.service'

const ACCOUNT = {
  email: 'ana@exemplo.com',
  name: 'Ana <Souza>',
  document: '***.456.789-**',
  hasPassword: true,
}

const RECEIPT: Receipt = {
  id: '2026-000128',
  paidOn: '2026-12-28',
  plan: 'monthly',
  total: 8991,
  discount: { code: 'NELCOTA10', amount: 999 },
  method: { kind: 'card', lastDigits: '4242' },
  refundedOn: null,
  periodEndsOn: '2027-01-27',
  nextChargeOn: '2027-01-28',
}

/** Money comes with a space that does not break, which reads as any other here. */
const plain = (text: string | undefined) => text?.replaceAll('\u00A0', ' ')

test('a receipt with a coupon shows the full price, what came off and what was paid', () => {
  const { lines, total } = buildReceipt(RECEIPT, ACCOUNT)

  expect(lines.map(({ amount }) => plain(amount))).toEqual(['R$ 99,90', '− R$ 9,99'])
  expect(lines[1]?.period).toBe('10% na primeira cobrança')
  expect(plain(total?.value)).toBe('R$ 89,91')
})

test('a refunded receipt ends at zero and has no next charge', () => {
  const paper = buildReceipt(
    { ...RECEIPT, refundedOn: '2026-12-30', nextChargeOn: null },
    ACCOUNT,
  )

  expect(plain(paper.lines.at(-1)?.amount)).toBe('− R$ 89,91')
  expect(plain(paper.total?.value)).toBe('R$ 0,00')
  expect(paper.facts.at(-1)?.value).toBe('Nenhuma')
  expect(paper.refund?.title).toBe('Valor devolvido em 30 de dezembro de 2026.')
})

test('the contract gives seven days from its own start', () => {
  const session: Session = {
    account: ACCOUNT,
    subscription: {
      status: 'active',
      plan: 'yearly',
      price: 89_900,
      startedOn: '2026-12-28',
      nextChargeOn: '2027-12-28',
      usableUntil: '2027-12-27',
      refundUntil: null,
      graceUntil: null,
      method: { kind: 'pix' },
      nextPlan: null,
    },
    receipts: [RECEIPT],
    devices: [],
  }
  const contract = buildContract(session)

  expect(contract?.id).toBe('2026-000128')
  expect(contract?.clauses[2]?.strong).toContain('4 de janeiro de 2027')
  expect(buildContract({ ...session, subscription: null })).toBeNull()
})

test('the file escapes what the person typed', () => {
  const file = toPaperFile('Recibo', [buildReceipt(RECEIPT, ACCOUNT)])

  expect(file.name).toBe('Recibo.html')
  expect(file.text).toContain('Ana &lt;Souza&gt;')
  expect(file.text).toContain('definir: razão social e CNPJ')
})
