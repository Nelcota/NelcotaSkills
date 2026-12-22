---
name: nelcota-back
description: >-
  Makes a web screen survive the trips people take without thinking: Back,
  reload, opening its link in a clean tab, and Back on a phone with something
  open on top. Decides which state belongs in the URL (search, filters, sort,
  page, tab), what only Back must restore (scroll, loaded items), what Back
  should close (modals, drawers) and what must never be kept, then fixes it and
  takes each trip in a browser. Use it when building or reviewing a screen with
  search, filters, sorting, pagination, tabs, "load more", a list that opens a
  detail, a modal or a drawer; when a page is reviewed before release; or when
  the user says a page forgets, loses filters, jumps to the top, Back leaves
  the site, or a link opens the wrong thing (in Portuguese: voltar, perde o
  filtro, volta pro topo, recarregar, revisar antes de publicar). Not for data
  lost after a failed form submit.
license: MIT
---

# Nelcota Back

People filter a list, open an item and press Back. They reload. They send the
link. On a phone they press Back to close whatever is on top. When a screen
forgets, they rarely report it: they start over or leave. So look for this on
every screen with state, **even when the request does not mention it**.

## 1. List the state of every screen

Read the code of every page in scope, the detail pages included. Write down each
thing a person can change and give it a row:

| State | Back | Reload | Clean tab |
|---|---|---|---|
| Search, filter, sort, page, a tab that swaps the content | kept | kept | kept |
| Scroll, items added by "load more" | kept | free | free |
| Modal, drawer, full-screen panel | closes only it | free | free |
| Menu, tooltip, accordion | free | free | free |

"Free" means leave it alone: do not add persistence nobody needs. Personal data
and tokens never go in the URL, whatever row they would fit: links are shared,
logged and kept in the history.

## 2. Fix it at the source

Tested code for each of these: [references/patterns.md](references/patterns.md).
With a router, use its own search params and scroll restoration; what each one
offers is in the same file.

- **The URL is the source of the first row.** One function reads it and draws,
  and it runs on load, on change and on `popstate`. A second copy in memory
  drifts from it.
- **A value from the URL is untrusted.** An unknown one falls back to the
  default.
- **Typing replaces, never pushes.** One history entry per letter makes Back
  useless. A click on a filter, a tab or a page may push or replace; if it
  pushes, Back must redraw the screen.
- **Scroll.** The browser restores it when the list is there on load. When the
  list arrives later, save the position with the history entry and restore it
  after the list is drawn.
- **Overlays get one history entry.** Opening pushes it, and every way to close
  (button, Esc, backdrop) goes back through it, so none is left behind.
- **Filters inside an overlay need one more step.** The entry pushed on open has
  its own URL. Going back to close returns to the URL from *before* the choice,
  and the filter the person just picked is undone, with the button as much as
  with Back. Carry the chosen URL over to the entry below, or keep the choice as
  a draft and write it after the overlay's entry is gone.

## 3. Take the trips

Take them in a real browser. Turn its back/forward cache off
(`--disable-features=BackForwardCache` in Chrome): with it on, the browser may
bring the whole page back from memory and hide these bugs.

After each trip compare the controls **and** the content. Browsers restore a
`<select>` or a field on their own, so it can say "Lowest price" over a list in
another order.

1. Change every control, load more, scroll, open an item, press Back.
2. Reload the list, then the detail page on a tab other than the first.
3. Open both URLs in a clean tab.
4. On a phone viewport, open each overlay and press Back: only it closes.
5. In an overlay with filters, choose one and close it: once with Back, once
   with its button. The list must show the choice both times.
6. Open and close each overlay twice with its button, then press Back once: it
   must leave the screen, not stop at a leftover entry.
7. Type a word in the search: at most one new history entry.

A scripted Back may stop at entries the browser's real button skips (Chrome
skips the ones added without a click or a key), so interact with the page before
judging a leftover entry.

## 4. Deliver

Say in a line or two what people will notice. Then name each trip that was not
taken, and why: reading the code is not taking the trip.
