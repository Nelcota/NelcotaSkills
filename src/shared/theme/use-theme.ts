import { useEffect, useSyncExternalStore } from 'react'

import { type Theme, useSession } from '#shared/backend'

import { readSavedTheme, saveTheme } from './saved-theme'

const LIGHT = '(prefers-color-scheme: light)'

const listeners = new Set<() => void>()

/** What was just chosen, shown at once while the account saves it. */
const chosen: { theme: Theme | null } = { theme: null }

export const showTheme = (theme: Theme | null) => {
  chosen.theme = theme

  for (const listener of listeners) listener()
}

const subscribe = (listener: () => void) => {
  const system = matchMedia(LIGHT)

  listeners.add(listener)
  system.addEventListener('change', listener)

  return () => {
    listeners.delete(listener)
    system.removeEventListener('change', listener)
  }
}

/** The theme the person chose. The site is dark until they say otherwise. */
export const useTheme = (): Theme => {
  const session = useSession()
  const theme = useSyncExternalStore(
    subscribe,
    () => chosen.theme,
    () => null,
  )

  const saved = useSyncExternalStore(subscribe, readSavedTheme, () => 'dark' as const)

  if (theme !== null) return theme

  if (session === null) return saved

  return session.settings?.theme ?? 'dark'
}

/** Keeps the theme of who is signed in in this browser, for the next page to start in it. */
export const useSaveTheme = () => {
  const session = useSession()
  const theme = useTheme()

  useEffect(() => {
    if (session !== null) saveTheme(theme)
  }, [session, theme])
}

/** The tone the customer's area is painted in. "system" follows the computer, even as it changes. */
export const useTone = (): 'dark' | 'light' => {
  const theme = useTheme()
  const isSystemLight = useSyncExternalStore(
    subscribe,
    () => matchMedia(LIGHT).matches,
    () => false,
  )

  if (theme !== 'system') return theme

  return isSystemLight ? 'light' : 'dark'
}
