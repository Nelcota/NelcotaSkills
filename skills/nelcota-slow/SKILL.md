---
name: nelcota-slow
description: >-
  Use when asked to review or publish an app that has a server or API, build a
  screen or a feature in it, or fix what people complain of (revisa, vai ao ar, faz
  a tela, quero poder, demora, não carrega, travou, duplicou, sumiu, sinal fraco).
  Call it first, before opening files: reading the code does not show these. Uses
  the page on a slow, failing connection in a real browser. Not for text or color.
license: MIT
---

# Nelcota Slow

On the developer's machine every answer takes 5 ms and always comes. On a phone
in the street answers take seconds, come out of order, never come, or get lost
**after** the server saved. None of it shows when reading the page or trying it
at the desk, so make the connection bad and use the page.

```
- [ ] 1. List what goes over the network
- [ ] 2. Build or fix, by the rules
- [ ] 3. Use the page on a bad connection
- [ ] 4. Deliver
```

## 1. List what goes over the network

Every request the page makes, and every file it loads:

| What | Kind | On a bad connection |
|---|---|---|
| List of orders | read | says it is loading, says it failed, tries again |
| Search as you type | read, repeated | the last word wins |
| Open an order | read, one of many | the last one opened wins, never shown as the earlier one |
| Add a note | save | once, however many times it is sent |
| Mark as done | change | not shown as done when it was not |
| Photos, map script | file | sized, and only when needed |

## 2. Build or fix, by the rules

Tested code for each one: [references/patterns.md](references/patterns.md).

- **Waiting, failed and empty are three messages.** "No orders found" while the
  orders are on their way is a lie, and people act on it.
- **Every request ends.** `fetch` has no time limit: without one, a lost signal is
  a "Loading…" forever. About 15 s for data, more for an upload.
- **What failed can be tried again** on the spot, without reloading the page.
- **The last request wins.** Two searches or two opened items may be answered in
  the opposite order. Cancel the earlier one, or drop its answer.
- **The old item leaves the screen when another is pressed.** Otherwise the person
  acts on Ana thinking it is Carlos.
- **What is already on the screen stays** when a refresh fails, and the page says it
  could not refresh.
- **A save answers the press at once**, and ignores the next presses until it ends.
- **A save that failed keeps what was typed.** Clear the field when the server
  confirms, never before.
- **Trying again never saves twice.** A failed answer does not mean a failed save:
  the server may have saved and the answer got lost. Turning the button off does
  not solve this one. Send a key made once per save, the same on every try, and
  have the server return the first result for a key it has seen. This needs a
  change in the server: do it when the server is in the project. When it is not,
  read the record again before sending again.
- **A change shown before the server confirms goes back** when it fails, with a word
  about it.
- **Pictures come in the size they are shown**, and what is used after a press loads
  on that press.

Repeat reads on your own if you like; never repeat a save on your own without the
key. Do not add an offline mode, a service worker or a queue of pending saves: they
are features, with problems of their own. Suggest them in a line if the people who
use the page really work without a signal.

## 3. Use the page on a bad connection

The script opens the page in a real browser and decides what happens to each
request. It needs Node 22.18+ (or Bun) and a Chromium, nothing to install. It takes
about a minute:

```sh
node <skill>/scripts/slow.ts http://localhost:4599 --start "node server.js" \
  --rows "#list li" \
  --search "#search" --open ".open" --panel "#details" --refresh "#refresh" \
  --fill "type:#note=Gate closed" --save "#save" --made "#notes li" \
  --press "#mark-done"
```

Give it what this page has and leave out the rest; with none of them it still tries
the loading. `--open` is what opens an item, inside a row, or `.` for the row
itself. `--made` is what one save adds one of: it is counted after a reload.
`--do "click:#tab"` is for what leads to the screen after every load.

`--start` starts the app for this run only, with `PORT` set to the port of the address,
and stops it at the end: use a free port. For an app that takes its port another way,
write it in the command (`"npm run dev -- --port 4599"`). Without `--start`, give the
address of an app that is already running, or an HTML file.

`--save` and `--press` **write to the data**. Data kept in memory is new on every
`--start`. When it is in a file or a database, work on a copy, never on the user's own
records. Do not point `--press` at a button
that deletes.

Each line is one of these:

- `PASS`.
- `FAIL`, with what a person would see. Fix until none is left.
- `LOOK`, for you to judge: open the page and decide.
- `skipped`, with the option that was missing. When the page has that part, it is a
  test you did not run: run again with the option.

Run it once for each screen that loads or saves on its own. A second form on the same
page is another run, with its own `--fill`, `--save` and `--made`.

What it does not see: uploads, answers over WebSocket or `EventSource`, requests made
by a service worker, and data that the server writes into the HTML.

## 4. Deliver

Say, in the words of who uses the page, what no longer happens ("the note is saved
once, even if the signal drops in the middle"). Name what is left and why. If no
browser could run, say that the page was never tried on a bad connection.
