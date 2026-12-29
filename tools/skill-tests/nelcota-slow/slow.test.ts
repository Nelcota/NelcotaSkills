// End to end: the page that references/patterns.md builds, and the same page written for the desk, each used on a
// bad connection in a real Chromium. Skipped without a browser.

import { describe, expect, test } from 'bun:test'
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { findBrowser } from '#skills/nelcota-slow/scripts/kit/browser.ts'

import { patternOf, serveOrders } from './orders-server.ts'

const CLI = fileURLToPath(
  new URL('../../../skills/nelcota-slow/scripts/slow.ts', import.meta.url),
)
const TIMEOUT = 150_000

const fixture = (name: string) =>
  readFileSync(new URL(`fixtures/${name}`, import.meta.url), 'utf8')

const SAVE = ['--fill', 'type:#note=Gate closed', '--save', '#save', '--made', '#notes li']
const EVERYTHING = [
  '--rows',
  '#list li',
  '--search',
  '#search',
  '--refresh',
  '#refresh',
  '--open',
  '.open',
  '--panel',
  '#details',
  '--press',
  '#mark',
  ...SAVE,
]

const PIECES = {
  notice: 'notice',
  search: 'search',
  refresh: 'refresh',
  list: 'list',
  details: 'details',
  customer: 'customer',
  status: 'status',
  markButton: 'mark',
  notes: 'notes',
  form: 'form',
  note: 'note',
  saveButton: 'save',
  saved: 'saved',
}

// The page with the code of every pattern, in the order the file gives it.
const patternsPage =
  () => `<!doctype html><html lang="en"><meta charset="utf-8"><title>Orders</title>
  <input id="search" aria-label="Search"><button id="refresh">Refresh</button>
  <p id="notice" role="status"></p><ul id="list"></ul>
  <section id="details" hidden><h2 id="customer"></h2><p>Status: <b id="status"></b></p>
    <button id="mark">Mark</button><ul id="notes"></ul>
    <form id="form"><input id="note" aria-label="Note"><button id="save">Save note</button></form>
    <p id="saved" role="status"></p></section>
  <script type="module">
    const [${Object.keys(PIECES).join(', ')}] = ${JSON.stringify(Object.values(PIECES))}.map((id) => document.getElementById(id))
    let current = null
    const drawRows = (rows) => {
      list.innerHTML = rows.map(({ id, customer }) => '<li data-id="' + id + '"><img src="/photos/' + id + '.svg?width=96" width="48" height="48" loading="lazy" alt=""><button class="open">' + customer + '</button></li>').join('')
    }
    const drawOrder = (order) => {
      current = order
      customer.textContent = order.customer
      status.textContent = order.status
      notes.innerHTML = order.notes.map(({ text }) => '<li>' + text + '</li>').join('')
    }
    ${['A request that always ends', 'A list that says how it is', 'Opening one of many', 'A save that happens once', 'A change with a way back'].map(patternOf).join('\n')}
    list.addEventListener('click', (event) => { if (event.target.matches('.open')) open(event.target.closest('li').dataset.id) })
    markButton.addEventListener('click', () => mark(current))
  </script></html>`

const run = async (html: string, options: string[]) => {
  const shop = await serveOrders(html)

  const result = await new Promise<{ code: number | null; lines: string[] }>((resolve) => {
    const child = spawn(process.execPath, [CLI, shop.url, ...options])
    let output = ''

    const read = (chunk: Buffer) => {
      output += chunk.toString()
    }

    child.stdout.on('data', read)
    child.stderr.on('data', read)
    child.once('close', (code) => resolve({ code, lines: output.trim().split('\n') }))
  })

  shop.close()

  return result
}

const those = (lines: string[], state: string) =>
  lines.filter((line) => line.startsWith(state)).map((line) => line.slice(8))

describe.skipIf(findBrowser(null) === null)('nelcota-slow in a real browser', () => {
  test.concurrent(
    'passes the page that its own patterns build',
    async () => {
      const { code, lines } = await run(patternsPage(), EVERYTHING)

      expect(lines.filter((line) => !line.startsWith('PASS'))).toEqual([])
      expect(lines).toHaveLength(14)
      expect(code).toBe(0)
    },
    TIMEOUT,
  )

  test.concurrent(
    'names what a person would see go wrong in the page written for the desk',
    async () => {
      const { code, lines } = await run(fixture('breaks.html'), EVERYTHING)
      const failed = those(lines, 'FAIL').join('\n')

      expect(code).toBe(1)
      expect(those(lines, 'FAIL')).toHaveLength(13)
      expect(those(lines, 'LOOK').join('\n')).toContain('nothing shows until /map.js arrives')
      expect(failed).toContain('6 pictures far larger than drawn')
      expect(failed).toContain('already says "No orders found"')
      expect(failed).toContain('no answer came for 30 s')
      expect(failed).toContain('the screen shows the first one, "Ana Lima"')
      expect(failed).toContain('took 6 of the 6 rows off the screen')
      expect(failed).toContain('saved 3 times')
      expect(failed).toContain('trying again saved it 2 times')
      expect(failed).toContain('the screen shows it as done, "Status: open"')
    },
    TIMEOUT,
  )
})

describe.skipIf(findBrowser(null) === null)('nelcota-slow with less to try', () => {
  test.concurrent(
    'tries a form with no list, and sees the typed text go',
    async () => {
      const { code, lines } = await run(fixture('form-only.html'), SAVE)

      expect(code).toBe(1)
      expect(those(lines, 'FAIL').join('\n')).toContain(
        'the save failed and what was typed is gone',
      )
      expect(those(lines, 'skipped')).toHaveLength(5)
    },
    TIMEOUT,
  )

  test.concurrent(
    'says when a page asks the server for nothing, and when it cannot be opened',
    async () => {
      const [still, blank] = await Promise.all([
        run('<!doctype html><title>Still</title><h1>Opening hours</h1>', []),
        run('<!doctype html><title>Nothing</title>', []),
      ])

      expect(still.code).toBe(0)
      expect(those(still.lines, 'skipped').join('\n')).toContain('asked the server for no data')
      expect(blank.code).toBe(3)
      expect(blank.lines.join('\n')).toContain('the page is blank')
    },
    TIMEOUT,
  )
})
