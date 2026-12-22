---
name: nelcota-lists
description: >-
  Keeps lists, tables, card grids and selects fast when the data grows from ten
  items to thousands: finds how many items each one really gets, puts only a
  slice in the page while search, count, sum, sort and "select all" still work
  on everything, removes the work repeated on every key, and proves it by typing
  on a slowed-down phone. Use it when building or reviewing a screen that draws
  a list, table, catalog, feed or select from an API or a database; when such a
  page is reviewed before release; or when the user says a page freezes, lags
  while typing, is heavy on the phone, or got slow as the data grew (in
  Portuguese: lista, tabela, catálogo, trava, lento, pesado, muitos registros,
  revisar antes de publicar). Not for slow servers or queries, bundle size, or
  lists that are short by nature.
license: MIT
---

# Nelcota Lists

A list is built with ten items and meets thousands in production. Nothing in the
code looks wrong, so nobody sees it until a phone freezes on each key. Check
every list for this, **even when the request does not mention speed**.

## 1. Find how many items it gets

For each list, table, grid and select whose items come from data, write down the
number it gets in production. Look at the API, the seed or mock data, the
database, comments and the request itself.

- Up to a few hundred, by nature (states, roles, a menu): leave it alone.
- Thousands, or a number that only grows (orders, clients, products, logs): do
  steps 2 to 4.
- Unknown: say so, and treat it as one that grows.

## 2. Put only a slice in the page

This is the fix that matters most, and the one usually left as "a next step if
it gets slow". With thousands of items it is already slow: **do it now**, in new
code and in a review, and tell the user in one line that the list has pages.

- **Table:** pages of 50 to 100 rows. **Cards or a feed:** the first 50 or so
  and a "show more" button that adds the next ones without redrawing the rest.
- **A virtual list** only when people must scroll through everything without a
  stop, and with a library the project has or the user agrees to add.
- `content-visibility`, a document fragment, a debounce and lazy pictures help,
  but **do not replace the slice**: thousands of elements still get created,
  styled and swapped.

The slice is only about drawing. Everything else speaks of the whole result:

| Must cover every item that matches | How it breaks |
|---|---|
| Search, filter and sort | applied to the page on screen only |
| Count and sum | says "100 orders" when there are 8,000 |
| "Select all" and actions on the selection | takes only the visible rows, or takes hidden ones without saying so |
| Export and print | leaves with one page |

A new search, filter or sort goes back to the first page. Keep the keyboard
focus on the button that changed the page, and disable it at the ends.

**Everything that describes the list follows every draw**: a label with the item
in view, "page 2 of 9", the empty message, the state of "select all". Such a
label is often updated on scroll only, and stays wrong after a search: call its
function at the end of the draw too, the first draw included.

## 3. Remove the work repeated on every key

Read the function that runs on `input` and follow everything it calls:

- `find` or `filter` inside a loop over the items: build a `Map` once, when the
  data arrives.
- Lowercase, accents and `Intl` formatting for every item on every key: prepare
  the search text once per item, create each formatter once.
- The same filter run two or three times in one draw: run it once, pass it on.
- `addEventListener` inside the draw function: it adds one more on every key.
- Measuring every element on scroll (`getBoundingClientRect` in a loop): measure
  only the slice, once per frame.

And around the list:

- **One request for the related data, not one per item.** Look for an endpoint
  that returns them together before writing a loop of `await`.
- **A background refresh** redraws only when the data changed, stops while the
  tab is hidden, and keeps the page, the selection and the focus.
- **Pictures:** `loading="lazy"` with the size reserved.
- **The download itself.** When the response is large, paging and searching
  belong on the server. Do it if the server is in the project and in scope. If
  not, say it: slicing in the browser does not shrink the download.

Tested code: [references/patterns.md](references/patterns.md).

## 4. Type on a slow phone

Run it in a real browser with the production number of items (repeat the sample
data if needed), a phone viewport and the CPU slowed 4 times. How to measure is
in [references/patterns.md](references/patterns.md#measure).

1. Open the page: count the elements in the list.
2. Type two letters, then **clear the search**. Clearing is the worst case: it
   brings everything back.
3. Go to the next page, sort, select all.
4. Wait for one background refresh.
5. Search for an item near the end of the data: it must appear, and every label
   around the list must speak of it.

Aim for no wait above 200 ms. Compare the count, the sum and the selection with
the numbers from before the change: they must be the same.

## 5. Deliver

Speed is one part of a review: fix the other defects of the screen as you would
without this skill.

Say what people will notice, that the list now has pages, and the longest wait
before and after. If it was not measured in a browser, say so. Name what is left
on the server.
