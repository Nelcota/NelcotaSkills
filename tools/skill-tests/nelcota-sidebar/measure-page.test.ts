import { expect, test } from 'bun:test'

import { isFaviconMiss } from '#skills/nelcota-sidebar/scripts/measure-page.ts'

test("the browser's own favicon request is not the page's error", () => {
  expect(
    isFaviconMiss({
      source: 'network',
      url: 'http://localhost:5173/favicon.ico',
      level: 'error',
    }),
  ).toBe(true)
  expect(
    isFaviconMiss({ source: 'network', url: 'http://localhost:5173/app.js', level: 'error' }),
  ).toBe(false)
  expect(
    isFaviconMiss({
      source: 'network',
      url: 'http://localhost:5173/assets/favicon.ico',
      level: 'error',
    }),
  ).toBe(false)
  expect(
    isFaviconMiss({
      source: 'javascript',
      url: 'http://localhost:5173/favicon.ico',
      level: 'error',
    }),
  ).toBe(false)
  expect(isFaviconMiss({ source: 'network', level: 'error' })).toBe(false)
})
