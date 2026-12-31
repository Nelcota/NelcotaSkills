import { expect, test } from 'bun:test'

import type { Session } from '#shared/backend'

import { listExported, listKept } from './your-data.service'

const NEW: Session = {
  account: { email: 'ana@exemplo.com', name: null, document: null, hasPassword: true },
  subscription: null,
  receipts: [],
  devices: [],
}

test('who only signed up sees the e-mail, and nothing empty', () => {
  expect(listKept(NEW).map(({ id }) => id)).toEqual(['email'])
  expect(listExported(NEW)).toHaveLength(1)
})

test('a name, a document and the open places are each a line', () => {
  const session: Session = {
    ...NEW,
    account: { ...NEW.account, name: 'Ana', document: '***.456.789-**' },
    accesses: [
      {
        id: 'a',
        place: 'Chrome',
        browser: null,
        system: null,
        isPhone: false,
        isCurrent: true,
        lastSeenOn: '2026-12-30',
      },
      {
        id: 'b',
        place: 'Safari',
        browser: null,
        system: null,
        isPhone: true,
        isCurrent: false,
        lastSeenOn: '2026-12-29',
      },
    ],
  }

  const kept = listKept(session)

  expect(kept.map(({ id }) => id)).toEqual(['email', 'name', 'document', 'access'])
  expect(kept.at(-1)?.value).toBe('2 navegadores')
})
