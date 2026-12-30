import { beforeEach, expect, test } from 'bun:test'

import { createDemoSettings } from './demo-settings'
import { createDemoStore } from './demo-state'

const ACCESS = { browser: null, system: null, isPhone: false, lastSeenOn: '2026-12-30' }

const build = () => {
  const store = createDemoStore()

  store.update((state) => ({
    ...state,
    session: {
      account: { email: 'ana@exemplo.com', name: null, document: null, hasPassword: true },
      subscription: null,
      receipts: [],
      devices: [],
      accesses: [
        { ...ACCESS, id: 'a', place: 'Chrome', isCurrent: true },
        { ...ACCESS, id: 'b', place: 'Safari', isCurrent: false },
        { ...ACCESS, id: 'c', place: 'Edge', isCurrent: false },
      ],
    },
  }))

  return { store, settings: createDemoSettings(store) }
}

beforeEach(() => {
  localStorage.clear()
})

test('saves the name, and keeps it when the server is down', async () => {
  const { store, settings } = build()

  await settings.saveName('Ana')

  expect((await settings.saveName('fora-do-ar')).ok).toBe(false)
  expect(store.read().session?.account.name).toBe('Ana')
})

test('one setting does not undo the other', async () => {
  const { store, settings } = build()

  await settings.saveSettings({ theme: 'light' })
  await settings.saveSettings({ hasNewsByEmail: true })

  expect(store.read().session?.settings).toEqual({ theme: 'light', hasNewsByEmail: true })
})

test('leaves one access, then every other but this one', async () => {
  const { store, settings } = build()

  await settings.leaveAccess('b')
  expect(store.read().session?.accesses?.map(({ id }) => id)).toEqual(['a', 'c'])

  await settings.leaveOthers()
  expect(store.read().session?.accesses?.map(({ id }) => id)).toEqual(['a'])
})
