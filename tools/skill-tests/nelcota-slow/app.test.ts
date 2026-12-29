import { expect, test } from 'bun:test'
import { createServer } from 'node:http'

import { isTaken, startApp } from '#skills/nelcota-slow/scripts/cli/app.ts'

const SERVER = `require('node:http').createServer((_, answer) => answer.end('up')).listen(process.env.PORT)`

const freePort = () =>
  new Promise<number>((resolve) => {
    const server = createServer().listen(0, () => {
      const address = server.address()

      server.close(() =>
        resolve(typeof address === 'object' && address !== null ? address.port : 0),
      )
    })
  })

test('starts the app on the port of the address, and leaves nothing running', async () => {
  const url = `http://localhost:${String(await freePort())}/`
  const app = await startApp(`node -e "${SERVER}"`, url)

  expect(app.ok).toBe(true)
  expect(await isTaken(url)).toBe(true)
  expect(await startApp('node -v', url)).toMatchObject({ ok: false })

  if (app.ok) app.value.stop()

  await Bun.sleep(300)

  expect(await isTaken(url)).toBe(false)
})

test('says what the command printed when it does not start', async () => {
  const url = `http://localhost:${String(await freePort())}/`
  const app = await startApp('node no-such-server.js', url)

  expect(app.ok).toBe(false)
  expect(app.ok ? '' : app.error).toContain('no-such-server.js')
})
