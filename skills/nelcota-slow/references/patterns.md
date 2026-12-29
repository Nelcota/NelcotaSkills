# Patterns for a bad connection

Plain JavaScript, tested in a real browser. In React, Vue or Svelte keep the same
order of steps; a data library that is already in the project (TanStack Query, SWR,
Apollo) does the first three on its own once a time limit is set.

- [A request that always ends](#a-request-that-always-ends)
- [A list that says how it is](#a-list-that-says-how-it-is)
- [Opening one of many](#opening-one-of-many)
- [A save that happens once](#a-save-that-happens-once)
- [The same key on the server](#the-same-key-on-the-server)
- [A change with a way back](#a-change-with-a-way-back)
- [Pictures and heavy files](#pictures-and-heavy-files)

## A request that always ends

With data, or with a reason that can be shown. `replaced` means that a newer request
took its place: say nothing.

```js
const LIMIT = 15_000

const ask = async (url, options, signal) => {
  const limit = AbortSignal.timeout(LIMIT)

  try {
    const response = await fetch(url, { ...options, signal: signal === undefined ? limit : AbortSignal.any([signal, limit]) })

    if (!response.ok) return { ok: false, reason: 'refused', status: response.status }

    return { ok: true, data: await response.json() }
  } catch {
    return { ok: false, reason: signal?.aborted === true ? 'replaced' : 'connection' }
  }
}
```

A refusal (`400`, `409`) is not a bad connection: show what the server said.

## A list that says how it is

The rows on the screen stay until the new ones arrive, so a refresh that fails takes
nothing away. `notice` is an element with `role="status"`.

```js
let latest = null

const load = async () => {
  latest?.abort()

  const mine = new AbortController()

  latest = mine
  notice.textContent = 'Loading orders…'

  const answer = await ask(`/api/orders?q=${encodeURIComponent(search.value)}`, {}, mine.signal)

  if (mine !== latest) return

  if (!answer.ok) {
    notice.textContent = 'The orders did not load. Check the connection and press Refresh.'

    return
  }

  drawRows(answer.data)
  notice.textContent = answer.data.length === 0 ? 'No orders found' : ''
}

search.addEventListener('input', load)
refresh.addEventListener('click', load)
load()
```

A wait of 200 ms before each search saves requests. It does not replace `mine !== latest`:
a slow answer still comes after a fast one.

## Opening one of many

The earlier item leaves the screen at the press, with its buttons.

```js
let wanted = null

const open = async (id) => {
  wanted = id
  details.hidden = true
  notice.textContent = 'Opening order…'

  const answer = await ask(`/api/orders/${id}`, {})

  if (wanted !== id) return

  if (!answer.ok) {
    notice.textContent = 'The order did not open. Press it again.'

    return
  }

  notice.textContent = ''
  details.hidden = false
  drawOrder(answer.data)
}
```

## A save that happens once

The key is made once for this text on this order, and every try sends the same one.
`aria-disabled` keeps the keyboard focus on the button, which `disabled` would drop.

```js
let attempt = null
let isSaving = false

const save = async (event) => {
  event.preventDefault()

  if (isSaving) return

  const url = `/api/orders/${wanted}/notes`
  const body = JSON.stringify({ text: note.value.trim() })

  if (attempt?.url !== url || attempt.body !== body) attempt = { url, body, key: crypto.randomUUID() }

  isSaving = true
  saveButton.setAttribute('aria-disabled', 'true')
  saveButton.textContent = 'Saving…'
  saved.textContent = ''

  const answer = await ask(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': attempt.key }, body })

  isSaving = false
  saveButton.removeAttribute('aria-disabled')
  saveButton.textContent = 'Save note'

  if (!answer.ok) {
    saved.textContent = 'The note was not confirmed. It is still here: press Save again.'

    return
  }

  attempt = null

  // Another order may have been opened meanwhile: its screen is not touched.
  if (!url.includes(`/${wanted}/`)) return

  note.value = ''
  saved.textContent = 'Note saved'
  drawOrder(answer.data)
}

form.addEventListener('submit', save)
```

`crypto.randomUUID` exists on HTTPS and on localhost only. On a plain `http://192.168…`
address make the key with `crypto.getRandomValues`.

## The same key on the server

The first result of a key is the result of every try. Here in memory; in a database it
is a column with a unique index, **written in the same transaction as the record**, so
that two tries arriving together cannot both save.

```js
const done = new Map()

const once = (key, work) => {
  if (key === undefined) return work()

  if (!done.has(key)) done.set(key, work())

  return done.get(key)
}

const addNote = (request, order, text) =>
  once(request.headers['idempotency-key'], () => {
    order.notes.push({ id: order.notes.length + 1, text })

    return { status: 201, body: order }
  })
```

Keep a key for a day. Do not keep a refusal: remove the key when the save is refused,
or the corrected try gets the old refusal back. When the page is served from another
address than the API, allow the header (`Access-Control-Allow-Headers: Idempotency-Key`).

Do not tell equal saves apart by their text and time alone: two people may write the
same note, and one may mean to write it twice.

## A change with a way back

```js
const mark = async (order) => {
  const before = order.status

  order.status = before === 'done' ? 'open' : 'done'
  drawOrder(order)

  const answer = await ask(`/api/orders/${order.id}/status`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: order.status }),
  })

  if (answer.ok) return

  order.status = before

  if (wanted === order.id) drawOrder(order)

  saved.textContent = 'The change did not reach the server. Try again.'
}
```

Send the status that is wanted (`done`), never "the other one": a second try of
"the other one" undoes the first. For money, stock or anything that cannot be taken
back, wait for the answer before showing it.

## Pictures and heavy files

```html
<img src="/photos/7.jpg?width=96" width="48" height="48" loading="lazy" alt="">
```

Ask for about twice the drawn size. When the server only has the original, resize it
there or in the build, not in the browser: by then it was already downloaded.

A script used after a press loads on that press. When it does not come, say so:

```js
const showMap = async (address) => {
  notice.textContent = 'Loading the map…'

  try {
    const { drawMap } = await import('/map.js')

    drawMap(map, address)
    notice.textContent = ''
  } catch {
    notice.textContent = 'The map did not load. Press it again.'
  }
}
```

An old script that is not a module goes in a `<script>` created at the press, with
`onload` and `onerror`. One that is needed on every page goes with `defer`.
