import { afterEach, expect, test } from 'bun:test'

import { readSavedTheme, saveTheme, THEME_KEY } from './saved-theme'

afterEach(() => localStorage.clear())

test('the site starts dark in a browser that never chose', () => {
  expect(readSavedTheme()).toBe('dark')
})

test('the last theme comes back', () => {
  saveTheme('system')

  expect(readSavedTheme()).toBe('system')
})

test('a value that is not a theme is ignored', () => {
  localStorage.setItem(THEME_KEY, 'blue')

  expect(readSavedTheme()).toBe('dark')
})
