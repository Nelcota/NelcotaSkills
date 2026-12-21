// End to end on the pages real apps produce: buttons centered by flex, right-to-left text, Tailwind v4 tokens,
// error pages, empty pages and hash URLs. A local server answers each one. Skipped without a Chromium.

import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { fromJson, type Report } from '#skills/nelcota-inkline/scripts/cli/report.ts'
import { findBrowser } from '#skills/nelcota-inkline/scripts/kit/browser.ts'

const CLI = fileURLToPath(
  new URL('../../../skills/nelcota-inkline/scripts/inkline.ts', import.meta.url),
)
const TIMEOUT = 90_000

const page = (body: string, head = '') =>
  `<!doctype html><html><head><style>body{margin:0;font:14px/20px sans-serif}${head}</style></head><body>${body}</body></html>`

const icon =
  '<svg width="16" height="16" viewBox="0 0 16 16"><rect x="2" y="2" width="12" height="12" fill="currentColor"/></svg>'

const LIST_CSS = 'aside{width:200px}.t{margin:4px 0}'

const list = (paddings: number[]) =>
  `<aside>${paddings.map((padding, index) => `<p class="t" style="padding-left:${String(padding)}px">Item ${String(index)}</p>`).join('')}</aside>`

const PAGES: Record<string, { body: string; status?: number }> = {
  '/buttons': {
    body: page(
      ['Sign in', 'Create an account', 'Sign out', 'Help']
        .map((label) => `<a class="button">${label}</a>`)
        .join(''),
      '.button{display:flex;justify-content:center;width:240px;padding:8px 0;margin:8px;border:1px solid #ccc}',
    ),
  },
  '/rtl': {
    body: page(
      `<nav dir="rtl">${['البريد', 'المشاريع الجديدة', 'المهام', 'التقارير الشهرية'].map((label, index) => `<a class="row">${icon}<span>${label}</span><span class="count">${String(index + 3)}</span></a>`).join('')}</nav>`,
      'nav{width:260px}.row{display:flex;align-items:center;gap:8px;padding:8px 12px}.count{margin-inline-start:auto}',
    ),
  },
  '/tailwind': {
    body: page(
      ['Inbox', 'Projects', 'Tasks']
        .map((label) => `<a class="row">${icon}<span>${label}</span></a>`)
        .join(''),
      ':root,:host{--spacing:.25rem}.row{display:flex;align-items:center;gap:calc(var(--spacing) * 2);padding:calc(var(--spacing) * 3)}',
    ),
  },
  '/wrap': {
    body: page(
      [
        'Inbox',
        'Projects shared with the whole design team',
        'Tasks',
        'Reports and monthly summaries',
      ]
        .map((label) => `<a class="row">${icon}<span>${label}</span></a>`)
        .join(''),
      '.row{display:flex;align-items:center;gap:8px;width:160px;padding:8px 12px}.row svg{flex:none}',
    ),
  },
  '/split': { body: page(list([25, 30, 30, 30, 31.5]), LIST_CSS) },
  '/indent': { body: page(list([30, 30, 30, 36, 36]), LIST_CSS) },
  '/sign': {
    body: page(
      `<ul>${['<a class="ln">Inbox</a>', '<a class="ln">Projects</a>', '<a class="ln">Tasks</a>'].map((link) => `<li class="it">${link}</li>`).join('')}<li class="it" style="padding-left:8px"><a class="ln" style="padding-left:16px">Reports</a></li></ul>`,
      'ul{list-style:none;margin:0;padding:0}.it{padding-left:16px}.ln{display:block;padding-left:12px}',
    ),
  },
  '/inline': {
    body: page(
      ['See our', 'Use our', 'Get our', 'Try our']
        .map((words, index) => `<p>${words} <a href="#">link ${String(index)}</a> today.</p>`)
        .join(''),
      'body{width:400px;padding:20px}',
    ),
  },
  '/box': {
    body: page(
      `<div>${'<button class="b">ICON</button>'.repeat(3)}<button class="b odd">ICON</button></div>`.replaceAll(
        'ICON',
        icon,
      ),
      '.b{display:flex;justify-content:center;align-items:center;width:32px;height:32px;padding:0;border:1px solid #999;background:#eee}.odd{align-items:flex-start;padding-left:4px;padding-right:2px}',
    ),
  },
  '/own-text-btn': {
    body: page(
      `<button class="btn ok">${icon}Salvar</button><button class="btn bad">${icon}Salvar</button>`,
      '.btn{display:inline-flex;gap:8px;height:40px;padding:0 12px;border:1px solid #ccc;font:14px/20px sans-serif}.ok{align-items:center}.bad{align-items:flex-start}',
    ),
  },
  '/sr-and-title': {
    body: page(
      `<aside><p class="lbl">One</p><p class="lbl">Two</p><p class="lbl">Three</p>` +
        `<button class="ib"><span class="sr-only">Close</span><svg width="24" height="24" viewBox="0 0 24 24"><rect x="14" y="8" width="8" height="8" fill="currentColor"/></svg></button>` +
        `<button class="ib"><svg width="24" height="24" viewBox="0 0 24 24"><title>Close</title><rect x="14" y="8" width="8" height="8" fill="currentColor"/></svg></button></aside>`,
      '.lbl{margin:4px 0;padding-left:16px}.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}.ib{display:flex;align-items:center;justify-content:center;width:36px;height:36px;padding:0;border:1px solid #999;background:#eee}',
    ),
  },
  '/spacer-svg': {
    body: page(
      `<button class="ib"><svg width="24" height="24" viewBox="0 0 24 24"><rect width="24" height="24" fill="transparent"/><rect x="14" y="8" width="8" height="8" fill="currentColor"/></svg></button>`,
      '.ib{display:flex;align-items:center;justify-content:center;width:36px;height:36px;padding:0;border:1px solid #999;background:#eee}',
    ),
  },
  '/error': { body: page('<p>Internal error</p><p>Try again</p><p>Later</p>'), status: 500 },
  '/empty': { body: page('') },
}

// node:http rather than Bun.serve: the test DOM replaces the global Response.
const server = createServer((request, response) => {
  const found = PAGES[new URL(request.url ?? '/', 'http://x').pathname]

  response.writeHead(found?.status ?? (found === undefined ? 404 : 200), {
    'content-type': 'text/html; charset=utf-8',
  })
  response.end(found?.body ?? 'not found')
})

const site = { origin: '' }
const work = mkdtempSync(join(tmpdir(), 'inkline-edge-'))

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))

  const address = server.address()

  if (address === null || typeof address === 'string') {
    throw new Error('the test server has no port')
  }

  site.origin = `http://127.0.0.1:${String(address.port)}`
})

// Windows can hold the folder for a moment after the last browser exits; a leftover temp folder is harmless.
afterAll(async () => {
  server.close()
  await rm(work, { recursive: true, force: true, maxRetries: 10 }).catch(() => undefined)
})

// Asynchronous on purpose: a blocking spawn would also block the server above from answering the browser.
const audit = (out: string, ...args: string[]) =>
  new Promise<{ code: number | null; report: Report | null }>((resolve) => {
    const child = spawn(process.execPath, [CLI, 'audit', ...args, '--out', out, '--no-shots'], {
      cwd: work,
      stdio: 'ignore',
    })

    child.once('exit', (code) => {
      const file = join(work, out, 'report.json')

      const parsed = existsSync(file) ? fromJson(readFileSync(file, 'utf8')) : null

      resolve({ code, report: parsed })
    })
  })

describe.skipIf(findBrowser(null) === null)('inkline on edge pages', () => {
  test(
    'text centered by flex in buttons of different lengths is not a miss',
    async () => {
      const { code, report } = await audit('buttons', `${site.origin}/buttons`, '--strict')

      expect(report?.total).toMatchObject({ miss: 0, warn: 0 })
      expect(code).toBe(0)
    },
    TIMEOUT,
  )

  test(
    'right-to-left rows line up on their right edge and their counts on the left',
    async () => {
      const { code, report } = await audit('rtl', `${site.origin}/rtl`, '--strict')

      expect(report?.total).toMatchObject({ miss: 0, warn: 0 })
      expect(report?.runs[0]?.sum.ok).toBeGreaterThan(0)
      expect(code).toBe(0)
    },
    TIMEOUT,
  )

  test(
    'a label that wraps to two lines in a centered row is centered on its whole block',
    async () => {
      const { report } = await audit('wrap', `${site.origin}/wrap`)

      expect(report?.total).toMatchObject({ miss: 0, warn: 0 })
    },
    TIMEOUT,
  )

  test(
    'the spacing scale comes from Tailwind v4 --spacing in a ":root, :host" rule',
    async () => {
      const { report } = await audit('tailwind', `${site.origin}/tailwind`)

      expect(report?.runs[0]?.scale).toEqual({ base: 4, src: '--spacing' })
    },
    TIMEOUT,
  )
})

describe.skipIf(findBrowser(null) === null)('inkline on pages it cannot audit', () => {
  test(
    'an error page and an empty page fail the run with exit 3, even with nothing over the limit',
    async () => {
      const failed = await audit('error', `${site.origin}/error`, '--fail-on-miss')
      const empty = await audit('empty', `${site.origin}/empty`)

      expect(failed.code).toBe(3)
      expect(failed.report?.runs[0]?.error).toContain('HTTP 500')
      expect(empty.code).toBe(3)
      expect(empty.report?.runs[0]?.error).toContain('nothing to measure')
    },
    TIMEOUT,
  )

  test(
    'a URL with a #fragment loads again at every breakpoint in one audit',
    async () => {
      const configFile = join(work, 'hash-bp.json')

      writeFileSync(configFile, JSON.stringify({ breakpoints: { desktop: 1440, mobile: 390 } }))

      const { code, report } = await audit(
        'hash',
        `${site.origin}/tailwind#top`,
        '--config',
        configFile,
      )

      expect(code).toBe(0)
      expect(report?.runs.map((entry) => entry.run)).toEqual(['desktop', 'mobile'])
      expect(report?.total.errors).toBe(0)
    },
    TIMEOUT,
  )
})

const findingsOf = (report: Report | null) =>
  (report?.runs[0]?.clusters ?? []).map(
    (cluster) =>
      `${cluster.sev} ${String(cluster.delta)} ${cluster.cause?.prop ?? '-'} ${cluster.cause?.is ?? '-'}${cluster.cause?.partial === true ? ' partial' : ''}`,
  )

describe.skipIf(findBrowser(null) === null)('inkline groups and causes', () => {
  test(
    'a stray value on one side does not hide a near miss on the other',
    async () => {
      const { report } = await audit('split', `${site.origin}/split`)

      expect(findingsOf(report).sort()).toEqual([
        'miss -5 padding-left 25px',
        'warn 1.5 padding-left 31.5px',
      ])
    },
    TIMEOUT,
  )

  test(
    'an indent of the full window is deliberate, and links inside sentences are not labels',
    async () => {
      const indent = await audit('indent', `${site.origin}/indent`)
      const inline = await audit('inline', `${site.origin}/inline`)

      expect(findingsOf(indent.report)).toEqual([])
      expect(findingsOf(inline.report)).toEqual([])
    },
    TIMEOUT,
  )

  test(
    'a difference that pushes the wrong way is never the cause',
    async () => {
      const { report } = await audit('sign', `${site.origin}/sign`)

      expect(findingsOf(report)).toEqual(['miss -4 padding-left 8px partial'])
    },
    TIMEOUT,
  )

  test(
    'an icon off vertically in its button is blamed on a vertical style',
    async () => {
      const { report } = await audit('box', `${site.origin}/box`)
      const box = report?.runs[0]?.clusters.find((cluster) =>
        cluster.axes.includes('box-center'),
      )

      expect(box?.cause?.prop).toBe('align-items')
    },
    TIMEOUT,
  )
})

describe.skipIf(findBrowser(null) === null)('inkline on accessible and spacer markup', () => {
  test(
    'a flex button with a direct icon and text node is checked on center-y',
    async () => {
      const { report } = await audit('own-text-btn', `${site.origin}/own-text-btn`)
      const clusters = report?.runs[0]?.clusters ?? []

      expect(clusters).toHaveLength(1)
      expect(clusters[0]?.axes).toEqual(['center-y'])
      expect(clusters[0]?.els[0]).toContain('.bad')
    },
    TIMEOUT,
  )

  test(
    'sr-only spans and svg titles do not hide icon boxes or pollute label-x',
    async () => {
      const { report } = await audit('sr-and-title', `${site.origin}/sr-and-title`)
      const clusters = report?.runs[0]?.clusters ?? []

      expect(clusters.some((cluster) => cluster.axes.includes('label-x'))).toBe(false)
      expect(
        clusters.some((cluster) => cluster.axes.includes('box-center') && cluster.n === 2),
      ).toBe(true)
    },
    TIMEOUT,
  )

  test(
    'a transparent SVG spacer rect does not blind box-center artwork checks',
    async () => {
      const { report } = await audit('spacer-svg', `${site.origin}/spacer-svg`)
      const box = report?.runs[0]?.clusters.find((cluster) =>
        cluster.axes.includes('box-center'),
      )

      expect(box?.sev).toBe('miss')
      expect(box?.cause?.prop).toBe('artwork')
    },
    TIMEOUT,
  )
})
