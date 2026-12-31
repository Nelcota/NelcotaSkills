import type { Session, Settings } from './backend-types.ts'

/** The news are opt-in: nobody gets an e-mail they did not ask for. */
const DEFAULT_SETTINGS: Settings = {
  theme: 'dark',
  hasNewsByEmail: false,
  hasChargeReminder: true,
  hasAutoUpdate: true,
  avatarColor: 'graphite',
  isCalm: false,
}

/** What the person chose, and what the site does until they choose. */
export const readSettings = (session: Pick<Session, 'settings'> | null): Settings => {
  return { ...DEFAULT_SETTINGS, ...session?.settings }
}
