import { afterEach, expect, test } from 'bun:test'

import { cleanup, render, screen } from '@testing-library/react'

import { AuditTable } from './audit-table'

const AUDIT = {
  columns: { item: 'Eixo', place: 'Onde', result: 'Desvio' },
  rows: [
    { item: 'label-x', place: 'Título', before: '-4 px', after: '0 px' },
    { item: 'icon-x', place: 'Ícone', before: '+3 px', after: '0 px' },
  ],
  count: null,
}

afterEach(cleanup)

test('rows closed so far show the result with the skill, the others what was found', () => {
  render(
    <AuditTable
      name="nelcota-inkline"
      audit={AUDIT}
      fixed={1}
    />,
  )

  const table = screen.getByRole('table', { name: 'Auditoria da nelcota-inkline' })
  const results = [...table.querySelectorAll('tbody tr')].map(
    (row) => row.lastElementChild?.textContent,
  )

  expect(results).toEqual(['0 px', '+3 px'])
  expect(table.querySelector('thead')?.textContent).toContain('1 aberto')
})
