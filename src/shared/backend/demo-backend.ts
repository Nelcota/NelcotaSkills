import type { Backend, Device, DeviceBackend, HelpBackend, LibraryBackend } from '#contract'
import { addDays } from '#contract'

import { createDemoAccount } from './demo-account'
import { createDemoBilling } from './demo-billing'
import { done, reach, sendMail, today, updateSession } from './demo-kit'
import { createDemoStore, type DemoStore } from './demo-state'

const ANSWER_DAYS = 5
const FIRST_TICKET = 417

const LAPTOP = { name: 'Notebook da Ana', system: 'Windows', kind: 'laptop' } as const
const DESKTOP = { name: 'Computador do estúdio', system: 'Mac', kind: 'desktop' } as const

/** The demo's computer is always the one it expects, so there is nothing to claim. */
const claimRequest: DeviceBackend['claimRequest'] = () => reach()

const createDevices = (store: DemoStore): DeviceBackend => {
  const nextRequest = () => {
    const computer = store.read().session?.devices.length === 0 ? LAPTOP : DESKTOP

    return { ...computer, id: crypto.randomUUID() }
  }

  const setConnected = async (id: string, isConnected: boolean) => {
    const reached = await reach()

    if (!reached.ok) return reached

    updateSession(store, (session) => ({
      ...session,
      devices: session.devices.map((device) =>
        device.id === id ? { ...device, isConnected } : device,
      ),
    }))

    return done(null)
  }

  return {
    claimRequest,
    findRequest: async () => {
      const reached = await reach()

      return reached.ok ? done(nextRequest()) : reached
    },
    allow: async () => {
      const reached = await reach()

      if (!reached.ok) return reached

      const device: Device = {
        ...nextRequest(),
        isConnected: true,
        isInUse: true,
        assistants: ['claude', 'cursor'],
      }

      updateSession(store, (session) => ({
        ...session,
        devices: [device, ...session.devices.map((item) => ({ ...item, isInUse: false }))],
      }))

      return done(device)
    },
    deny: () => reach(),
    disconnect: (id) => setConnected(id, false),
    reconnect: (id) => setConnected(id, true),
    sendCommandByEmail: async () => {
      const reached = await reach()
      const email = store.read().session?.account.email

      if (reached.ok && email !== undefined) {
        sendMail(store, { kind: 'connect-command', to: email })
      }

      return reached
    },
  }
}

const createLibrary = (store: DemoStore): LibraryBackend => ({
  markOpened: async (skills) => {
    await Promise.resolve()

    updateSession(store, (session) => ({
      ...session,
      openedSkills: [...new Set([...(session.openedSkills ?? []), ...skills])],
    }))
  },
  setFavorite: async (skill, isFavorite) => {
    await Promise.resolve()

    updateSession(store, (session) => {
      const others = (session.favoriteSkills ?? []).filter((name) => name !== skill)

      return { ...session, favoriteSkills: isFavorite ? [...others, skill] : others }
    })
  },
})

const createDemoHelp = (store: DemoStore): HelpBackend => ({
  sendMessage: async ({ topic, message, email }) => {
    const reached = await reach(message)

    if (!reached.ok) return reached

    const sent = store.read().mails.filter(({ kind }) => kind === 'help-received').length
    const id = `${today().slice(0, 4)}-${String(FIRST_TICKET + sent).padStart(4, '0')}`
    const answerBy = addDays(today(), ANSWER_DAYS)

    sendMail(store, {
      kind: 'help-received',
      to: email,
      reference: id,
      ticket: { topic, message, answerBy },
    })

    return done({ id, topic, email, answerBy })
  },
})

const openDemo = () => {
  const store = createDemoStore()

  const backend: Backend = {
    account: createDemoAccount(store),
    billing: createDemoBilling(store),
    devices: createDevices(store),
    library: createLibrary(store),
    help: createDemoHelp(store),
    readSession: () => store.read().session,
    readState: () => 'ready',
    refresh: () => Promise.resolve(),
    subscribe: store.subscribe,
  }

  return {
    backend,
    /** The messages the demo "sent", for the inbox page that stands in for the person's e-mail. */
    inbox: {
      read: () => store.read().mails,
      subscribe: store.subscribe,
    },
  }
}

/** Marked as pure so that the build of the site, where nobody asks for it, leaves it all out. */
export const demo = /* @__PURE__ */ openDemo()
