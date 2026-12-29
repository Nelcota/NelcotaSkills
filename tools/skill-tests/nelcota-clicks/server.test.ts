import { describe, expect, test } from 'bun:test'

import { findBrowser } from '#kit/browser.ts'

import { click, TIMEOUT } from './run-clicks.ts'
import { serveShop } from './shop-server.ts'

const SIGN_IN = ['--sign-in', 'type:input[name=name]=ana', '--sign-in', 'click:button']

describe.skipIf(findBrowser(null) === null)('an app with a server', () => {
  test(
    'signs in once, and nothing a click saves or deletes reaches the server',
    async () => {
      const app = await serveShop()
      const { code, output } = await click(app.url, SIGN_IN)

      app.close()

      expect(output).toContain('2 things tried: 2 answer')
      expect(code).toBe(0)
      expect(app.writes).toEqual([])
    },
    TIMEOUT,
  )

  test(
    'reaches what a dialog holds with --do, and says what is behind it',
    async () => {
      const app = await serveShop()
      const { output } = await click(app.url, [...SIGN_IN, '--do', 'click:#open'])

      app.close()

      expect(output).toContain('left  "New order", "Delete order"')
      expect(output).toContain('3 things tried: 1 answer, 0 do not, 0 to judge, 2 left')
      expect(app.writes).toEqual([])
    },
    TIMEOUT,
  )

  test(
    'fails, and does not pass, when it cannot get to the screen',
    async () => {
      const app = await serveShop()
      const { code, output } = await click(app.url, ['--sign-in', 'click:#nowhere'])

      app.close()

      expect(output).toContain('nothing visible matches #nowhere')
      expect(code).toBe(3)
    },
    TIMEOUT,
  )
})
