// End to end: the page that references/patterns.md builds, and the same page written for the desk, each used on a
// bad connection in a real Chromium. Skipped without a browser.

import { describe, expect, test } from 'bun:test'

import { findBrowser } from '#skills/nelcota-slow/scripts/kit/browser.ts'

import { patternOf } from './orders-server.ts'
import { fixture, run, SAVE, those, TIMEOUT } from './run-slow.ts'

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

// Real pages move: a banner that arrives pushes the button away between the press and the release.
const MOVES = `addEventListener('pointerdown', () => {
  document.body.insertAdjacentHTML('afterbegin', '<div style="height:80px"></div>')
}, { capture: true, once: true })`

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
    ${MOVES}
    list.addEventListener('click', (event) => { if (event.target.matches('.open')) open(event.target.closest('li').dataset.id) })
    markButton.addEventListener('click', () => mark(current))
  </script></html>`

describe.skipIf(findBrowser(null) === null)('nelcota-slow in a real browser', () => {
  test.concurrent(
    'passes the page that its own patterns build, though the page moves under the pointer',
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
