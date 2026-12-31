import type { Account, AccountBackend, Session } from '#contract'

import { done, reach, today, updateSession } from './demo-kit'
import type { DemoStore } from './demo-state'

const HERE = {
  id: 'here',
  place: 'Este navegador',
  browser: null,
  system: null,
  isPhone: false,
  isCurrent: true,
} as const

/** Where the account is open. One just created is open here and nowhere else. */
const accessesOf = ({ accesses }: Session) => {
  return accesses ?? [{ ...HERE, lastSeenOn: today() }]
}

const saveAccount = async (store: DemoStore, part: Partial<Account>, hint?: string) => {
  const reached = await reach(hint)

  if (!reached.ok) return reached

  updateSession(store, (session) => ({
    ...session,
    account: { ...session.account, ...part },
  }))

  return done(null)
}

export const createDemoSettings = (
  store: DemoStore,
): Pick<
  AccountBackend,
  'leaveAccess' | 'leaveOthers' | 'saveName' | 'savePhoto' | 'saveSettings'
> => ({
  saveName: (name) => saveAccount(store, { name }, name),
  savePhoto: (photo) => saveAccount(store, { photo }),
  saveSettings: async (change) => {
    const reached = await reach()

    if (!reached.ok) return reached

    updateSession(store, (session) => ({
      ...session,
      settings: { ...session.settings, ...change },
    }))

    return done(null)
  },
  leaveAccess: async (id) => {
    const reached = await reach()

    if (!reached.ok) return reached

    updateSession(store, (session) => ({
      ...session,
      accesses: accessesOf(session).filter((access) => access.id !== id),
    }))

    return done(null)
  },
  leaveOthers: async () => {
    const reached = await reach()

    if (!reached.ok) return reached

    updateSession(store, (session) => ({
      ...session,
      accesses: accessesOf(session).filter(({ isCurrent }) => isCurrent),
    }))

    return done(null)
  },
})
