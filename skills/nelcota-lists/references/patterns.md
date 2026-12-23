# Patterns

Plain browser APIs, to adapt to the project's own names and framework.

- [Table with pages](#table-with-pages)
- [Show more](#show-more)
- [React](#react)
- [Background refresh](#background-refresh)
- [Paging on the server](#paging-on-the-server)
- [Measure](#measure)

## Table with pages

`prepare` runs once, when the data arrives. `matches` runs once per change.
`draw` only touches one page. `start` runs once, after `prepare`.

```js
const PAGE = 100
const money = new Intl.NumberFormat('en', { style: 'currency', currency: 'USD' })
const plain = (text) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

const selected = new Set()
let items = []
let result = []
let page = 0

const prepare = (orders, clients) => {
  const names = new Map(clients.map((client) => [client.id, client.name]))

  items = orders.map((order) => {
    const client = names.get(order.clientId) ?? ''

    return { ...order, client, text: plain(`${order.id} ${client}`) }
  })
}

const drawRow = (item) => {
  const row = document.createElement('tr')
  const box = document.createElement('input')
  box.type = 'checkbox'
  box.value = item.id
  box.checked = selected.has(item.id)
  box.setAttribute('aria-label', `Select order ${item.id}`)

  for (const value of [box, `#${item.id}`, item.client, money.format(item.total)]) {
    const cell = document.createElement('td')
    cell.append(value)
    row.append(cell)
  }

  return row
}

const drawCount = () => {
  const sum = result.reduce((total, item) => total + item.total, 0)
  const on = result.filter((item) => selected.has(item.id)).length
  const away = selected.size - on // ticked before this search, which does not show them

  selectAll.checked = on > 0 && on === result.length
  selectAll.indeterminate = on > 0 && on < result.length
  count.textContent = `${result.length} orders · ${money.format(sum)} · ${selected.size} selected${away > 0 ? `, ${away} not in this search` : ''}`
}

// Back from an order, a reload and a link open the same search on the same page
const remember = () => {
  const url = new URL(location.href)
  const values = { q: searchInput.value.trim(), page: page > 0 ? String(page + 1) : '' }

  for (const [name, value] of Object.entries(values)) {
    if (value) url.searchParams.set(name, value)
    if (!value) url.searchParams.delete(name)
  }

  history.replaceState(history.state, '', url)
}

const draw = () => {
  const last = Math.max(0, Math.ceil(result.length / PAGE) - 1)
  page = Math.min(page, last)

  list.replaceChildren(...result.slice(page * PAGE, (page + 1) * PAGE).map(drawRow))
  place.textContent = `Page ${page + 1} of ${last + 1}`
  previous.disabled = page === 0
  next.disabled = page === last
  drawCount()
  remember()
}

const find = () => {
  const term = plain(searchInput.value.trim())
  result = items.filter((item) => item.text.includes(term))
}

const search = () => {
  find()
  page = 0
  draw()
}

const start = () => {
  const params = new URLSearchParams(location.search)
  searchInput.value = params.get('q') ?? ''
  page = Math.max(0, Math.trunc(Number(params.get('page')) || 1) - 1)
  find()
  draw()
}

const go = (step) => {
  page += step
  draw()
}

searchInput.addEventListener('input', search)
previous.addEventListener('click', () => go(-1))
next.addEventListener('click', () => go(1))

// One listener for every row, instead of one per row
list.addEventListener('change', (event) => {
  const id = Number(event.target.value)

  if (event.target.checked) selected.add(id)
  if (!event.target.checked) selected.delete(id)

  drawCount()
})

// Every order that matches, on all pages
selectAll.addEventListener('change', () => {
  for (const item of result) {
    if (selectAll.checked) selected.add(item.id)
    if (!selectAll.checked) selected.delete(item.id)
  }

  draw()
})
```

Give `count` a `role="status"`, so the new total is announced after a search.
Beside "select all", say how many it takes ("Select all 8,000"): the person sees
only 100.

Add a debounce only if typing is still slow after this. It delays the work, it
does not remove it.

## Show more

For cards and feeds. The next items are added at the end; the ones already on
screen are not created again. `drawCard` returns one element, with `tabindex="-1"`:
the button disappears with the last items, and the focus moves to the first new
card instead of falling to the page.

```js
const STEP = 48
let found = []
let shown = 0

const showMore = () => {
  const first = shown
  const hadFocus = document.activeElement === more

  cards.append(...found.slice(shown, shown + STEP).map(drawCard))
  shown = Math.min(shown + STEP, found.length)
  more.hidden = shown === found.length
  if (hadFocus && more.hidden) cards.children[first]?.focus()
  countCards.textContent = `${shown} of ${found.length} products`
}

const showResult = (products) => {
  found = products
  shown = 0
  cards.replaceChildren()
  showMore()
}

more.addEventListener('click', showMore)
```

A `display` in the button's CSS wins over `hidden`, and the button stays on screen
after the last item. Look at it with a search that finds one item; if it is
still there, add this:

```css
[hidden] {
  display: none !important;
}
```

## React

The search field updates at once; the list follows with a deferred value. The
prepared text and the result are memoized apart, so a page change filters
nothing.

```tsx
import { useDeferredValue, useMemo, useState } from 'react'

type Order = { id: number; client: string; total: number }

const PAGE = 100

export const Orders = ({ orders }: { orders: Order[] }) => {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const term = useDeferredValue(search.trim().toLowerCase())

  const items = useMemo(
    () => orders.map((order) => ({ order, text: `${order.id} ${order.client}`.toLowerCase() })),
    [orders],
  )
  const result = useMemo(() => items.filter((item) => item.text.includes(term)), [items, term])

  const last = Math.max(0, Math.ceil(result.length / PAGE) - 1)
  const current = Math.min(page, last)

  return (
    <section>
      <label>
        Search{' '}
        <input
          type="search"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value)
            setPage(0)
          }}
        />
      </label>
      <p role="status">{result.length} orders</p>
      <ul>
        {result.slice(current * PAGE, (current + 1) * PAGE).map(({ order }) => (
          <li key={order.id}>
            #{order.id} {order.client}
          </li>
        ))}
      </ul>
      <button type="button" disabled={current === 0} onClick={() => setPage(current - 1)}>
        Previous
      </button>
      <button type="button" disabled={current === last} onClick={() => setPage(current + 1)}>
        Next
      </button>
    </section>
  )
}
```

With a router, keep `search` and `page` in its search params instead of `useState`,
or Back from an order opens page 1.

`useDeferredValue` alone does not save a list of thousands: React can pause
between components, but the browser still lays out every row at the end.

## Background refresh

Compare before drawing, and do not ask while nobody is looking.

```js
let previousText = ''

const refresh = async () => {
  if (document.hidden) return

  const response = await fetch('/api/orders')

  if (!response.ok) return

  const text = await response.text()

  if (text === previousText) return

  previousText = text
  update(JSON.parse(text))
}

setInterval(refresh, 5000)
document.addEventListener('visibilitychange', refresh)
```

`update` calls `prepare`, `find` and `draw`: the current search runs again, and `page`
and `selected` stay as they are. If the server sends an `ETag` or accepts "changed since",
use it: this version still downloads everything each time.

## Paging on the server

When the server is in the project, move the four things together. Moving only the
page leaves a search that sees 100 items.

- Request: `?q=&status=&sort=&page=&size=`, with a maximum `size` on the server.
- Answer: `{ items, count, sum }`, with `count` and `sum` of everything that
  matches.
- "Select all" sends the filter, not a list of ids the browser does not have.
- Sort by a unique field at the end (`total, id`), or items repeat and vanish
  between pages.
- In the browser, ignore an answer that is not from the last search: abort the
  previous request with an `AbortController`.

## Measure

Paste it in the console before using the page. It prints each wait a person
feels.

```js
const show = (entries) => {
  for (const entry of entries.getEntries()) console.log(entry.name, Math.round(entry.duration), 'ms')
}

new PerformanceObserver(show).observe({ type: 'event' })
new PerformanceObserver(show).observe({ type: 'longtask' })
```

- `keydown`, `input` or `click` is the time from the action to the next paint.
  The browser reports only the ones of 104 ms or more.
- `self` is a block of the main thread. With a debounce the key looks fast and
  the block comes later, so read both.
- Slow the CPU in Chrome's Performance panel, or by script with
  `Emulation.setCPUThrottlingRate` (`{ rate: 4 }`) through the DevTools protocol,
  Playwright or Puppeteer. Use real key presses: setting `value` from a script
  is not measured as an interaction.
