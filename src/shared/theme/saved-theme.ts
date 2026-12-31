import type { Theme } from '#shared/backend'

/** Read too by the script in `shared/layout/first-paint.tsx`. */
export const THEME_KEY = 'nelcota-theme'

const isTheme = (value: string | null): value is Theme => {
  return value === 'dark' || value === 'light' || value === 'system'
}

/** What this browser painted last time: right away, while the account is not known yet. */
export const readSavedTheme = (): Theme => {
  try {
    const value = localStorage.getItem(THEME_KEY)

    return isTheme(value) ? value : 'dark'
  } catch {
    return 'dark'
  }
}

/** Storage throws in some private windows, and the page then starts dark. */
export const saveTheme = (theme: Theme) => {
  try {
    localStorage.setItem(THEME_KEY, theme)

    return true
  } catch {
    return false
  }
}
