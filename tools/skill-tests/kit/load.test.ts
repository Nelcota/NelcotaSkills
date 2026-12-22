import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { once } from 'node:events'
import { createServer } from 'node:http'

import { findBrowser, launchBrowser, type Launched } from '#kit/browser.ts'
import { connectCdp, type Cdp } from '#kit/cdp.ts'
import { createLoader, isDead } from '#kit/load.ts'
import { isRecord } from '#kit/result.ts'

const BROWSER_TIMEOUT = 60_000
const LATE = 1200

const LATE_PAGE =
  '<p>Loading</p><script>fetch("/list").then((r) => r.json()).then((l) => { document.querySelector("p").textContent = l[0] })</script>'

const PAGES = new Map([
  ['/tracker', '<h1>Orders</h1><img src="/hangs" alt="">'],
  ['/late', LATE_PAGE],
])

const JSON_ANSWERS = new Map([
  ['/list', { after: LATE, body: '["Ana"]' }],
  ['/data', { after: 0, body: '{"a":1}' }],
])

// The test DOM replaces fetch and Response, so the server is Node's.
const server = createServer((request, response) => {
  const path = request.url ?? '/'
  const json = JSON_ANSWERS.get(path)

  if (path === '/hangs') return

  if (json !== undefined) {
    setTimeout(() => {
      response.writeHead(200, { 'content-type': 'application/json' }).end(json.body)
    }, json.after)

    return
  }

  response
    .writeHead(200, { 'content-type': 'text/html' })
    .end(`<!doctype html><title>t</title><body>${PAGES.get(path) ?? '<h1>Orders</h1>'}`)
})

const start = (cdp: Cdp, url: string) => async () => {
  const response = await cdp.send('Page.navigate', { url })

  return isRecord(response) && typeof response['loaderId'] === 'string'
}

const open: { browser: Launched | null } = { browser: null }

const addressOf = (path: string) => {
  const address = server.address()

  return `http://127.0.0.1:${String(isRecord(address) ? address['port'] : '')}${path}`
}

const textOf = (value: unknown, name: string) => (isRecord(value) ? String(value[name]) : '')

// A tab of its own through the browser's socket: the test DOM's fetch refuses the DevTools address.
const onTab = async <T>(run: (cdp: Cdp) => Promise<T>) => {
  const client = await connectCdp(open.browser?.wsUrl ?? '')

  try {
    const target = await client.send('Target.createTarget', { url: 'about:blank' })
    const session = await client.send('Target.attachToTarget', {
      targetId: textOf(target, 'targetId'),
      flatten: true,
    })
    const cdp = client.session(textOf(session, 'sessionId'))

    await Promise.all(
      ['Page.enable', 'Runtime.enable', 'Network.enable'].map((method) => cdp.send(method)),
    )

    return await run(cdp)
  } finally {
    client.close()
  }
}

const textAfter = (path: string) =>
  onTab(async (cdp) => {
    const loader = createLoader(cdp)

    await loader.open(addressOf(path), start(cdp, addressOf(path)))
    await loader.settle()

    const read = await cdp.send('Runtime.evaluate', { expression: 'document.body.innerText' })

    return isRecord(read) ? textOf(read['result'], 'value') : ''
  })

const failureOf = (url: string) =>
  onTab((cdp) =>
    createLoader(cdp)
      .open(url, start(cdp, url))
      .then(
        () => 'opened',
        (error: unknown) => String(error),
      ),
  )

const goesOnWithoutTheTracker = async () => {
  expect(await textAfter('/tracker')).toBe('Orders')
}

const saysThePageCrashed = async () => {
  expect(await failureOf('chrome://kill')).toContain('crashed the browser tab')
  expect(await textAfter('/')).toBe('Orders')
}

// The system may hold the crashed tab past the limit, as Linux does on CI while it saves the tab's memory.
const givesUpOnACrash = async () => {
  const failure = await failureOf('chrome://crash')

  expect(isDead(failure)).toBe(true)
  expect(failure).toContain('crashed')
  expect(await textAfter('/')).toBe('Orders')
}

describe.skipIf(findBrowser(null) === null)('opening a page in a real Chromium', () => {
  beforeAll(async () => {
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    open.browser = await launchBrowser(findBrowser(null) ?? '', 'nelcota-kit-')
  }, BROWSER_TIMEOUT)

  afterAll(async () => {
    await open.browser?.close()
    server.closeAllConnections()
    server.close()
  })

  test(
    'goes on with the parsed page when a tracker never answers',
    goesOnWithoutTheTracker,
    BROWSER_TIMEOUT,
  )

  test('waits for the list a page asks for after it opens', async () => {
    expect(await textAfter('/late')).toBe('Ana')
  })

  test('refuses what is not an HTML page', async () => {
    expect(await failureOf(addressOf('/data'))).toContain(
      'is application/json, not an HTML page',
    )
  })

  test(
    'says that the page crashed instead of waiting for it',
    saysThePageCrashed,
    BROWSER_TIMEOUT,
  )

  test(
    'takes a tab that crashed for dead, however late the system reports it',
    givesUpOnACrash,
    BROWSER_TIMEOUT,
  )
})
