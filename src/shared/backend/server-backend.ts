import type { Backend } from '#contract'

import * as account from './account.operations'
import * as billing from './billing.operations'
import * as device from './device.operations'
import { act, ask, serverStore } from './server-store'
import { sendHelpMessage } from './session.operations'
import * as settings from './settings.operations'

const accountBackend: Backend['account'] = {
  signUp: (email) => ask(() => account.signUp({ data: { email } })),
  confirmEmail: (data) => act(() => account.confirmEmail({ data })),
  sendCodeAgain: (email) => ask(() => account.sendCodeAgain({ data: { email } })),
  signIn: (data) => act(() => account.signIn({ data })),
  signInWithGoogle: () => act(() => account.signInWithGoogle()),
  signOut: async () => {
    const outcome = await ask(() => account.signOut())

    if (outcome.ok) serverStore.forget()
  },
  sendEmailLink: (data) => ask(() => account.sendEmailLink({ data })),
  openEmailLink: (data) => act(() => account.openEmailLink({ data })),
  setPassword: (data) => act(() => account.setPassword({ data })),
  changeEmail: (data) => ask(() => account.changeEmail({ data })),
  saveName: (name) => act(() => settings.saveName({ data: { name } })),
  savePhoto: (photo) => act(() => settings.savePhoto({ data: { photo } })),
  saveSettings: (data) => act(() => settings.saveSettings({ data })),
  connectGoogle: (password) => act(() => settings.connectGoogle({ data: { password } })),
  disconnectGoogle: (password) => act(() => settings.disconnectGoogle({ data: { password } })),
  startTwoSteps: (password) => ask(() => settings.startTwoSteps({ data: { password } })),
  confirmTwoSteps: (code) => act(() => settings.confirmTwoSteps({ data: { code } })),
  stopTwoSteps: (password) => act(() => settings.stopTwoSteps({ data: { password } })),
  renewRecoveryCodes: (password) =>
    ask(() => settings.renewRecoveryCodes({ data: { password } })),
  updateSkills: () => act(() => device.updateSkills()),
  leaveAccess: (id) => act(() => settings.leaveAccess({ data: { id } })),
  leaveOthers: () => act(() => settings.leaveOthers()),
  exportData: () => ask(() => account.exportData()),
  deleteAccount: async (password) => {
    const outcome = await ask(() => account.deleteAccount({ data: { password } }))

    if (outcome.ok) serverStore.forget()

    return outcome
  },
}

const billingBackend: Backend['billing'] = {
  checkCoupon: (data) => ask(() => billing.checkCoupon({ data })),
  payWithCard: (data) => act(() => billing.payWithCard({ data })),
  createPix: (data) => ask(() => billing.createPix({ data })),
  readPix: async () => {
    const outcome = await ask(() => billing.readPix())

    if (outcome.ok && outcome.value === 'paid') await serverStore.refresh()

    return outcome
  },
  changePlan: (plan) => act(() => billing.changePlan({ data: { plan } })),
  keepPlan: () => act(() => billing.keepPlan()),
  payWithPixFromNowOn: () => act(() => billing.payWithPixFromNowOn()),
  payWithCardFromNowOn: (card) => act(() => billing.payWithCardFromNowOn({ data: { card } })),
  stopRenewal: () => act(() => billing.stopRenewal()),
  askRefund: () => act(() => billing.askRefund()),
  renewAgain: () => act(() => billing.renewAgain()),
}

const deviceBackend: Backend['devices'] = {
  findRequest: () => ask(() => device.findRequest()),
  claimRequest: (code) => ask(() => device.claimRequest({ data: { code } })),
  allow: (id) => act(() => device.allow({ data: { id } })),
  deny: () => ask(() => device.deny()),
  disconnect: (id) => act(() => device.disconnect({ data: { id } })),
  reconnect: (id) => act(() => device.reconnect({ data: { id } })),
  sendCommandByEmail: () => ask(() => device.sendCommandByEmail()),
}

/** Marks and stars change under the finger. If the server refuses, the screen goes back. */
const libraryBackend: Backend['library'] = {
  markOpened: async (skills) => {
    serverStore.guess((session) => ({
      ...session,
      openedSkills: [...new Set([...(session.openedSkills ?? []), ...skills])],
    }))

    const outcome = await ask(() => device.markOpened({ data: { skills: [...skills] } }))

    if (!outcome.ok) await serverStore.refresh()
  },
  setFavorite: async (skill, isFavorite) => {
    serverStore.guess((session) => {
      const others = (session.favoriteSkills ?? []).filter((name) => name !== skill)

      return { ...session, favoriteSkills: isFavorite ? [...others, skill] : others }
    })

    const outcome = await ask(() => device.setFavorite({ data: { skill, isFavorite } }))

    if (!outcome.ok) await serverStore.refresh()
  },
}

/** Asks the server of the site for everything. */
export const serverBackend: Backend = {
  account: accountBackend,
  billing: billingBackend,
  devices: deviceBackend,
  library: libraryBackend,
  help: { sendMessage: (data) => ask(() => sendHelpMessage({ data })) },
  readSession: () => serverStore.read().session,
  readState: () => serverStore.read().state,
  refresh: serverStore.refresh,
  subscribe: serverStore.subscribe,
}
