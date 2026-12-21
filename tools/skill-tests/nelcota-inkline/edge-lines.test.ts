// End to end on where a line starts and ends: sections of a long page, indented blocks between members,
// list items that open with a bold word, chips, wrapped text and rows of a title over a description; and a
// scenario that opens a phone menu with a tap. Skipped without a Chromium.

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
  `<!doctype html><html><head><style>body{margin:0;font:14px/20px sans-serif}main{width:600px;padding:20px}p{margin:4px 0}${head}</style></head><body><main>${body}</main></body></html>`

const icon =
  '<svg width="16" height="16" viewBox="0 0 16 16"><rect x="2" y="2" width="12" height="12" fill="currentColor"/></svg>'

const lines = (count: number, padding: number, word: string) =>
  Array.from(
    { length: count },
    (_, index) => `<p style="padding-left:${String(padding)}px">${word} ${String(index)}</p>`,
  ).join('')

const PAGES: Record<string, string> = {
  '/sections': page(
    `<h2>First section of the page</h2>${lines(4, 20, 'Card')}<h2 style="margin-top:120px">Second section of the page</h2>${lines(3, 24, 'Item')}`,
  ),
  '/card-between': page(
    `${lines(4, 20, 'Card')}<div style="height:200px;margin:8px 0;background:#ddd"></div>${lines(3, 24, 'Item')}`,
  ),
  '/indented-gap': page(
    `${lines(2, 20, 'Folder')}${lines(6, 36, 'file.md')}<p style="padding-left:23px">Pick one</p>`,
  ),
  '/lead-bold': page(
    `<ul>${['Sidebar', 'Rail', 'Collapsed panel', 'Band'].map((word) => `<li><strong>${word}</strong>: what it means here.</li>`).join('')}</ul>`,
    'ul{padding-left:20px;margin:0}',
  ),
  '/flex-chip': page(
    `${lines(2, 6, 'Asked')}${['Without', 'With', 'Again'].map((name) => `<div class="cap"><span class="chip">${name}</span><span>Answer</span></div>`).join('')}`,
    '.cap{display:flex;justify-content:space-between;width:300px;margin:4px 0}.chip{padding:2px 5px;border-radius:99px;background:#ddd}',
  ),
  '/wrapped-trailing': page(
    `${[
      'Pick a skill from the list on the page',
      'Run the command in your terminal now',
      'Ask the way you always do, in your own words',
    ]
      .map((words) => `<div class="step"><span class="dot">1</span><span>${words}</span></div>`)
      .join('')}<div class="bar"><span>Step 1</span><button class="next">Next</button></div>`,
    '.step{display:flex;gap:16px;width:200px;margin:4px 0}.dot{flex:none}.bar{display:flex;justify-content:space-between;width:199px}.next{border:0;background:#ddd}',
  ),
  '/phone-menu': page(
    `<nav><button class="desktop" style="display:none">Skills</button><button class="phone" style="margin-left:200px" onclick="document.body.dataset.open = 'yes'">Menu</button></nav>${lines(3, 0, 'Item')}`,
  ),
  '/title-over-text': page(
    ['Chaos', 'Inkline', 'Sidebar']
      .map(
        (name) =>
          `<a class="row">${icon}<span class="col"><span>${name}</span><span>A sentence under the name that says what it does.</span></span></a>`,
      )
      .join(''),
    '.row{display:flex;gap:12px;width:280px;padding:8px}.row svg{flex:none;margin-top:2px}.col{display:flex;flex-direction:column}',
  ),
}

// node:http rather than Bun.serve: the test DOM replaces the global Response.
const server = createServer((request, response) => {
  const found = PAGES[new URL(request.url ?? '/', 'http://x').pathname]

  response.writeHead(found === undefined ? 404 : 200, {
    'content-type': 'text/html; charset=utf-8',
  })
  response.end(found ?? 'not found')
})

const site = { origin: '' }
const work = mkdtempSync(join(tmpdir(), 'inkline-lines-'))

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
const audit = (name: string, ...args: string[]) =>
  new Promise<Report | null>((resolve) => {
    const child = spawn(
      process.execPath,
      [CLI, 'audit', `${site.origin}/${name}`, '--out', name, '--no-shots', ...args],
      {
        cwd: work,
        stdio: 'ignore',
      },
    )

    child.once('exit', () => {
      const file = join(work, name, 'report.json')
      const parsed = existsSync(file) ? fromJson(readFileSync(file, 'utf8')) : null

      resolve(parsed)
    })
  })

// Pages where every member lines up once lines start and end where the eye sees them: [name, page, least ok].
const CLEAN: [string, string, number][] = [
  [
    'sections apart, with a heading drawn across the line between them, are judged apart',
    'sections',
    7,
  ],
  [
    'a card drawn across the line between two runs of text ends the line, as a heading does',
    'card-between',
    7,
  ],
  [
    'a list item that opens with a bold word lines up by that word, not by the text after it',
    'lead-bold',
    4,
  ],
  ['a chip in a flex row lines up by its box, not by the text inside it', 'flex-chip', 0],
  [
    'wrapped text at the end of a row has a ragged edge, so it is not a trailing item',
    'wrapped-trailing',
    0,
  ],
  [
    'an icon at the top of a stretched row of a title over a description is not off center',
    'title-over-text',
    0,
  ],
]

describe.skipIf(findBrowser(null) === null)('inkline on where lines start and end', () => {
  test.each(CLEAN)(
    '%s',
    async (_, name, ok) => {
      const report = await audit(name)

      expect(report?.total).toMatchObject({ miss: 0, warn: 0 })
      expect(report?.runs[0]?.sum.ok).toBeGreaterThanOrEqual(ok)
    },
    TIMEOUT,
  )

  test(
    'indented lines between members never reach the line, so a miss below them is still caught',
    async () => {
      const report = await audit('indented-gap')

      expect(report?.total.miss).toBe(1)
    },
    TIMEOUT,
  )
})

describe.skipIf(findBrowser(null) === null)('inkline scenario steps on a phone', () => {
  test(
    'a step clicks the visible match of a selector list, with a tap',
    async () => {
      const configFile = join(work, 'phone-menu.json')
      const open = {
        name: 'open',
        steps: [{ click: '.desktop, .phone' }, { waitFor: '[data-open]' }],
      }

      writeFileSync(
        configFile,
        JSON.stringify({ breakpoints: { mobile: 390 }, scenarios: [open] }),
      )

      const report = await audit('phone-menu', '--config', configFile, '--scenario', 'open')

      expect(report?.runs.map((run) => run.error ?? 'ok')).toEqual(['ok'])
    },
    TIMEOUT,
  )
})
