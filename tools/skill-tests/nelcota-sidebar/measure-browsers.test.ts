import { afterAll, expect, test } from 'bun:test'
import { spawn } from 'node:child_process'
import { globSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { findBrowser } from '#skills/nelcota-sidebar/scripts/kit/browser.ts'

// measure.ts in a real browser, on the pages that used to fool it.
const SCRIPT = fileURLToPath(
  new URL('../../../skills/nelcota-sidebar/scripts/measure.ts', import.meta.url),
)
const EXAMPLE = readFileSync(
  new URL('../../../skills/nelcota-sidebar/examples/app.html', import.meta.url),
  'utf8',
)
const RAIL = fileURLToPath(new URL('fixtures/rail.html', import.meta.url))
const HAS_CHROME = findBrowser(null) !== null
const EXAMPLE_FLAGS = [
  '--toggle',
  '#collapse-toggle',
  '--menu',
  '#menu-button',
  '--shortcut',
  'ControlOrMeta+B',
]

// The full Chromium of Playwright, which draws frames faster than 60 a second and asks for /favicon.ico
// like Chrome and Edge do (its headless shell, found first, does neither).
const findFullChromium = () => {
  const cache =
    process.env['PLAYWRIGHT_BROWSERS_PATH'] ??
    (process.platform === 'win32'
      ? join(process.env['LOCALAPPDATA'] ?? '', 'ms-playwright')
      : join(homedir(), '.cache', 'ms-playwright'))
  const pattern =
    process.platform === 'win32'
      ? 'chromium-*/chrome-win*/chrome.exe'
      : 'chromium-*/chrome-linux*/chrome'

  return (
    globSync(pattern, { cwd: cache })
      .map((file) => join(cache, file))
      .toSorted()
      .at(-1) ?? null
  )
}

const FULL_CHROMIUM = findFullChromium()
const folder = mkdtempSync(join(tmpdir(), 'nelcota-sidebar-pages-'))

afterAll(() => {
  rmSync(folder, { recursive: true, force: true })
})

const writePage = (name: string, html: string) => {
  const file = join(folder, name)
  writeFileSync(file, html)

  return file
}

// The example over http, and a 404 for anything else, as a dev server without a favicon answers.
// node:http, because the test DOM replaces the runtime's Response.
const serveExample = async () => {
  const server = createServer((request, response) => {
    const isPage = request.url === '/'

    response.writeHead(isPage ? 200 : 404, { 'content-type': 'text/html' })
    response.end(isPage ? EXAMPLE : 'not found')
  })

  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))

  const address: AddressInfo | string | null = server.address()
  const port = typeof address === 'object' && address !== null ? address.port : 0

  return {
    url: `http://127.0.0.1:${String(port)}/`,
    close: () => new Promise((done) => server.close(done)),
  }
}

// Spawned, not run in sync: the test's own server has to answer the browser meanwhile.
const runCli = (args: string[]) =>
  new Promise<{ stdout: string; status: number | null }>((done) => {
    const child = spawn(process.execPath, [SCRIPT, ...args])
    let stdout = ''

    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString()
    })
    child.stderr.on('data', (chunk: Buffer) => {
      stdout += chunk.toString()
    })
    child.on('close', (status) => done({ stdout, status }))
  })

test.skipIf(FULL_CHROMIUM === null)(
  'the example passes over http in the full Chromium: fast frames and the favicon request',
  async () => {
    const server = await serveExample()

    try {
      const result = await runCli([
        server.url,
        ...EXAMPLE_FLAGS,
        '--browser',
        FULL_CHROMIUM ?? '',
      ])

      expect(result.stdout).toContain('PASS')
      expect(result.status).toBe(0)
    } finally {
      await server.close()
    }
  },
  90_000,
)

test.skipIf(!HAS_CHROME)(
  'the rail and panel pass with their columns named in either order',
  async () => {
    const flags = ['--toggle', '#panel-toggle', '--shortcut', 'Control+B', '--no-mobile']
    const panelFirst = await runCli([RAIL, ...flags, '--column', '.panel', '--column', '.rail'])

    expect(panelFirst.stdout).toContain('PASS')
    expect(panelFirst.status).toBe(0)
  },
  60_000,
)

test.skipIf(!HAS_CHROME)(
  'a collapsed width written as a number fails at every density',
  async () => {
    const html = EXAMPLE.replace(
      /(\[data-collapsed="true"\][^{]*\{\s*width: )var\(--sb-rail\)/,
      '$14rem',
    )
    const result = await runCli([
      writePage('fixed-rail.html', html),
      '--toggle',
      '#collapse-toggle',
      '--no-mobile',
      '--no-persist',
    ])

    expect(html).toContain('width: 4rem;')
    expect(result.stdout).toContain(
      '--sb-row 2rem · closed: sidebar: rail width expected 48, found 64',
    )
    expect(result.status).toBe(1)
  },
  60_000,
)

test.skipIf(!HAS_CHROME)(
  'a closed modal kept hidden in the page is not taken for the open drawer',
  async () => {
    const palette =
      '<div role="dialog" aria-modal="true" aria-label="Search" hidden><input aria-label="Search"></div>'
    const page = writePage(
      'hidden-modal.html',
      EXAMPLE.replace('</body>', `${palette}\n</body>`),
    )
    const result = await runCli([page, ...EXAMPLE_FLAGS])

    expect(result.stdout).toContain('PASS')
    expect(result.status).toBe(0)
  },
  60_000,
)

test.skipIf(!HAS_CHROME)(
  'a page that never saves the state still fails the reload after the second, longer try',
  async () => {
    const save =
      "try { localStorage.setItem('sidebar', collapsed ? 'collapsed' : 'open') } catch {}"

    expect(EXAMPLE).toContain(save)

    const page = writePage('no-save.html', EXAMPLE.replace(save, ''))
    const result = await runCli([page, ...EXAMPLE_FLAGS])

    expect(result.stdout).toContain('reload ✗')
    expect(result.stdout).toContain('the state is forgotten')
    expect(result.status).toBe(1)
  },
  60_000,
)

// Work in the first frame after a click, as on a busy computer: the browser then holds the
// transition back for a frame, which used to read as a curve that starts slowly.
const BUSY_FRAME = `<script>
  document.addEventListener('click', () => requestAnimationFrame(() => {
    const start = performance.now()
    while (performance.now() - start < 14);
  }), true)
</script>`

test.skipIf(!HAS_CHROME)(
  'a transition held back for a frame passes, and an ease-in is still caught',
  async () => {
    const curve = 'transition: width 200ms cubic-bezier(0.23, 1, 0.32, 1)'
    const flags = ['--toggle', '#collapse-toggle', '--no-mobile', '--no-persist']
    const busy = EXAMPLE.replace('</body>', `${BUSY_FRAME}\n</body>`)

    expect(EXAMPLE).toContain(curve)

    const good = await runCli([writePage('busy.html', busy), ...flags])
    const slow = await runCli([
      writePage('busy-ease-in.html', busy.replace(curve, 'transition: width 200ms ease-in')),
      ...flags,
    ])

    expect(good).toMatchObject({ status: 0 })
    expect(slow.stdout).toContain('the width starts slowly')
    expect(slow.status).toBe(1)
  },
  60_000,
)
