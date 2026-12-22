// The local server: files, folder indexes, 404, traversal blocks and malformed paths answered cleanly.

import { expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { get } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

import { serveLocal, servePage } from '#kit/serve.ts'

// node:http, not fetch: the test DOM replaces fetch with one that enforces the same-origin policy.
// The path is sent as written: the client must not fix the malformed escape before the server sees it.
const statusOf = (url: string, path: string) =>
  new Promise<number>((resolve, reject) => {
    const { hostname, port } = new URL(url)

    get({ hostname, port, path, agent: false }, (response) => {
      response.resume()
      resolve(response.statusCode ?? 0)
    }).on('error', reject)
  })

const servesAndRefusesBadPaths = async () => {
  const root = mkdtempSync(join(tmpdir(), 'chaos-serve-'))
  const dir = join(root, 'site')

  mkdirSync(dir)
  writeFileSync(join(root, 'secret.txt'), 'secret')
  writeFileSync(join(dir, 'index.html'), '<h1>ok</h1>')

  const served = await serveLocal(dir)

  try {
    expect(await statusOf(served.url, '/')).toBe(200)
    expect(await statusOf(served.url, '/missing.png')).toBe(404)
    expect(await statusOf(served.url, '/..%2fsecret.txt')).toBe(404)
    expect(await statusOf(served.url, '/img/100%.png')).toBe(400)
    expect(await statusOf(served.url, '/')).toBe(200)
  } finally {
    await served.close()
    rmSync(root, { recursive: true, force: true })
  }
}

test(
  'malformed escapes return 400, path traversal is blocked, and the server keeps answering',
  servesAndRefusesBadPaths,
)

// The URL of a served file names it escaped: "%" would be a broken escape and "#" would start a hash.
const servesFilesWithUrlCharacters = async () => {
  const root = mkdtempSync(join(tmpdir(), 'chaos-serve-'))

  writeFileSync(join(root, '100%.html'), '<h1>full</h1>')
  writeFileSync(join(root, 'a#b c.html'), '<h1>hash</h1>')

  const percent = await serveLocal(join(root, '100%.html'))
  const hash = await serveLocal(join(root, 'a#b c.html'))

  try {
    const percentUrl = new URL(percent.url)
    const hashUrl = new URL(hash.url)

    expect(hashUrl.hash).toBe('')
    expect(await statusOf(percent.url, percentUrl.pathname)).toBe(200)
    expect(await statusOf(hash.url, hashUrl.pathname)).toBe(200)
  } finally {
    await percent.close()
    await hash.close()
    rmSync(root, { recursive: true, force: true })
  }
}

test(
  'a file whose name has % or # is served at a URL that reaches it',
  servesFilesWithUrlCharacters,
)

const servesTheFolderAbove = async () => {
  const root = mkdtempSync(join(tmpdir(), 'chaos-serve-'))
  const page = join(root, 'site', 'pages', 'home.html')

  mkdirSync(join(root, 'site', 'pages'), { recursive: true })
  writeFileSync(join(root, 'secret.txt'), 'secret')
  writeFileSync(join(root, 'site', 'base.css'), 'body{}')
  writeFileSync(join(root, 'site', 'pages', 'own.css'), 'body{}')
  writeFileSync(
    page,
    '<link rel="stylesheet" href="../base.css"><link rel="stylesheet" href="/own.css">',
  )

  const served = await servePage(`${pathToFileURL(page).href}?tab=1#list`)

  try {
    expect(served.url).toEndWith('/pages/home.html?tab=1#list')
    expect(await statusOf(served.url, '/pages/home.html')).toBe(200)
    expect(await statusOf(served.url, '/base.css')).toBe(200)
    expect(await statusOf(served.url, '/own.css')).toBe(200)
    expect(await statusOf(served.url, '/..%2fsecret.txt')).toBe(404)
  } finally {
    await served.close()
    rmSync(root, { recursive: true, force: true })
  }
}

test(
  'a page that loads ../ files gets the folder above, and nothing beyond it',
  servesTheFolderAbove,
)

test('an address that is not a file on disk is left as it is', async () => {
  expect((await servePage('http://localhost:3000/a')).url).toBe('http://localhost:3000/a')
  expect((await servePage('file:///no/such/page.html')).url).toBe('file:///no/such/page.html')
  expect((await servePage(null)).url).toBeNull()
})
