# Patterns

Plain browser APIs, to adapt to the project's own names and framework.

- [State in the URL](#state-in-the-url)
- [Overlays, and filters inside them](#overlays-and-filters-inside-them)
- [Load more and scroll](#load-more-and-scroll)
- [Routers](#routers)

## State in the URL

`read` is the only place that knows the parameters and their defaults. `draw`
sets the controls and the content from it, so they cannot disagree.

```js
const PAGE = 20
const offers = (select, value) => [...select.options].some((option) => option.value === value)

const read = () => {
  const params = new URLSearchParams(location.search)
  const status = params.get('status') ?? ''

  return {
    q: params.get('q') ?? '',
    status: offers(statusSelect, status) ? status : '',
    shown: history.state?.shown ?? PAGE,
  }
}

let chosen = '' // the URL picked inside an overlay, below

const change = (values) => {
  const url = new URL(location.href)

  for (const [name, value] of Object.entries(values)) {
    if (value) url.searchParams.set(name, value)
    if (!value) url.searchParams.delete(name)
  }

  if (history.state?.overlay) chosen = url.href

  history.replaceState({ ...history.state, shown: PAGE }, '', url)
  draw()
}

searchInput.addEventListener('input', () => change({ q: searchInput.value }))
statusSelect.addEventListener('change', () => change({ status: statusSelect.value }))
```

The `<select>` already lists the values it accepts: a second list drifts from it.
If you do need a new top-level `const`, search every script of the page for its
name first. Classic `<script>` files share one scope, and a name declared twice
stops the whole file, so the page comes up empty.

Defaults stay out of the URL. Spread `history.state` when replacing it: routers
and the patterns below keep their own keys there.

## Overlays, and filters inside them

The history entry says whether the overlay is open; the element follows it. That
covers Back, Forward and a reload with it open.

```js
const syncPanel = () => {
  const isOpen = history.state?.overlay === 'filters'

  if (isOpen && !panel.open) panel.showModal()
  if (!isOpen && panel.open) panel.close()
}

filtersButton.addEventListener('click', () => {
  history.pushState({ ...history.state, overlay: 'filters' }, '')
  syncPanel()
})

// The button and Esc both end in "close": drop the entry that is left.
applyButton.addEventListener('click', () => panel.close())
panel.addEventListener('close', () => {
  if (history.state?.overlay) history.back()
})

addEventListener('popstate', () => {
  // The entry below still has the URL from before the choice.
  if (chosen && !history.state?.overlay) {
    history.replaceState({ ...history.state, shown: PAGE }, '', chosen)
    chosen = ''
  }

  syncPanel()
  draw()
})

syncPanel()
draw()
```

`panel` is a `<dialog>`, which brings the focus handling and Esc. Chrome on
Android closes an open `<dialog>` on Back by itself, and the `close` handler
then removes the entry; other browsers need the entry for Back to close it.

In a component framework, derive "is open" from the router's location state
instead of a `useState`, and close with its `navigate(-1)`. The step for filters
is the same: write the chosen params after the overlay's entry is gone, with
`replace`.

If the overlay is only a view of an item (a quick look at a product), it may
have its own URL instead. Then a clean tab must open it too.

## Load more and scroll

Both belong to the history entry, not to the URL: Back restores them, and a
shared link starts at the top.

```js
moreButton.addEventListener('click', () => {
  history.replaceState({ ...history.state, shown: read().shown + PAGE }, '')
  draw()
})

let timer
addEventListener('scroll', () => {
  clearTimeout(timer)
  timer = setTimeout(() => history.replaceState({ ...history.state, y: scrollY }, ''), 100)
})

const y = history.state?.y ?? 0 // read before anything scrolls

loadOrders().then((orders) => {
  all = orders
  draw()
  scrollTo(0, y)
})
```

Needed only when the list arrives after load. If it is in the HTML, or drawn
before the first paint, leave `history.scrollRestoration` on `auto` and write
none of this. In a single-page app, clear the timer when the route changes. A
list that scrolls inside its own element needs that element's `scrollTop`.

## Routers

Check the installed version's docs before using these.

| Router | State in the URL | Scroll |
|---|---|---|
| React Router | `useSearchParams`; `{ replace: true, preventScrollReset: true }` on change | `<ScrollRestoration />`, in framework and data mode only (`createBrowserRouter`, not `<BrowserRouter>`) |
| TanStack Router | `validateSearch` on the route, `Route.useSearch()`; `navigate({ search, replace: true, resetScroll: false })` | `scrollRestoration: true` in `createRouter` (off by default) |
| Next.js App Router | `useSearchParams` to read; `window.history.replaceState` or `pushState` to write without a server round trip | kept on Back; `scroll: false` when only the params change |

A server that sends every path to the app must be set up for the detail pages'
URLs, or a reload there is a 404.
