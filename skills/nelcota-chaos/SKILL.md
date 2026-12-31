---
name: nelcota-chaos
description: >-
  Use when a screen meets real people, data and networks, or is about to go
  live: very long names, missing fields, no results, API down, translation,
  small phones, zoom, double clicks, or things that jump on load, hover or
  click (dados de verdade, API fora do ar, tela branca, nome gigante, tela que
  pula). Runs the page under each one in a real browser and names what breaks.
  For a weak or slow connection use nelcota-slow.
license: MIT
---

# Nelcota Chaos

A screen built with demo data works with demo data. Real users have
86-character names, accounts with no invoices, APIs that answer 500, phones
320px wide and text zoomed to 200%. Chaos runs the page in a real Chromium
under each of those conditions, measures what breaks, and points at the one
declaration or code path that lets it break, so the fix happens once, at the
cause, instead of once per symptom.

It is an audit with a closed loop: baseline, structural fix, re-audit, and
no regressions anywhere.

## Requirements

For multiple audits of the same app, reuse one dedicated test profile and
its existing CDP port. Run one audit at a time. Use separate ports and
profiles for different accounts or trust boundaries.


- Node 22.18 or later (runs the `.ts` scripts directly), or Bun.
- Any Chromium: Chrome, Edge, Chromium or a Playwright download. Found on its
  own; set `CHROME_PATH` or `--browser` to pick one.
- No dependencies to install.

## What it does to the page

Every scenario runs at every viewport (1280, 768, 375 and 320 by default),
after a `baseline` run that every other one is compared with.

| Group | Scenarios |
|---|---|
| `content` | `strings` worst-case names, emails, money, URLs · `i18n` pseudo-localization, 40% longer · `media` every image fails · `density` lists grown to 40 items |
| `network` | `empty` empty lists · `empty-fields` blank strings and nulls · `slow` 2.5s per request · `error` HTTP 500 · `offline` · `double-click` on the configured buttons |
| `a11y` | `zoom` text at 200% (WCAG 1.4.4) · `overlays` every menu, popover and disclosure opened |
| `interaction` | `jumps` late data and pictures, a changing number, hover, a wrong value in each field, a press on each kind of button: what moves without being asked to |
| `viewport` | `baseline` alone: contrast, target size, broken images, layout shift |

What each one changes, and what it skips, is in
[references/scenarios.md](references/scenarios.md). How each break is
measured is in [references/detectors.md](references/detectors.md).

**The write guard.** Every POST, PUT, PATCH, DELETE and GraphQL mutation is
answered by the audit itself with `200 {}`, and whatever the page sends over a
WebSocket is dropped, in the page and in its frames, cross-site ones (a
payment or chat widget) included. Only `--allow-writes` turns it off, and only
for a local backend with throwaway data.

It does not cover everything a server can treat as a write: a GET with a side
effect (`/logout`, an unsubscribe link), a socket opened inside a worker,
WebRTC or WebTransport. The `overlays`, `double-click` and `jumps` runs click real
buttons. On a signed-in app, audit with a test account, and tell the user
this before attaching to a production session.

## The loop

Copy this checklist into the work and tick it as you go.

```
- [ ] 1. Baseline: audit, save the report and screenshots
- [ ] 2. Read the groups top down, open each screenshot
- [ ] 3. Fix each group once, at its cause, within the rules below
- [ ] 4. Re-audit with --against: same plan, same seed, compare
- [ ] 5. Deliver: "critical N → 0 · major N → 0" and the before/after images
```

### 1. Baseline

From the project folder, with the dev server URL, a file or a folder:

```sh
node <skill>/scripts/chaos.ts audit http://localhost:5173 --out .chaos/before --format text
```

If the project has a `.chaosrc.json`, it supplies the URL, routes, viewports,
the steps to reach the screen and the buttons to double-click. If the screen
needs a click to show its content, or has a submit button, write one first:
[references/config.md](references/config.md).

For a page behind a login, start Chrome with remote debugging, sign in there,
and attach. The audit opens its own tab with the same cookies; your tab is
never touched.

```sh
# macOS
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --remote-debugging-port=9222 --user-data-dir="$HOME/.nelcota-chrome"
# Linux
google-chrome --remote-debugging-port=9222 --user-data-dir="$HOME/.nelcota-chrome"
```

```powershell
# Windows (PowerShell); Edge works too: "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
& "$env:ProgramFiles\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9222 --user-data-dir="$env:LOCALAPPDATA\nelcota-chrome"
```

Then, from the project folder:

```sh
node <skill>/scripts/chaos.ts audit --cdp http://127.0.0.1:9222 --tab app.example.com --out .chaos/before
```

Never type the user's password into anything: they sign in themselves.

### 2. Read the groups top down

Findings are grouped by **root cause**: forty table rows clipped by one
`white-space: nowrap` are one group. Groups come sorted by severity
(`critical`, `major`, `warning`), then by reach. Each group says:

- `cause`: the kind of cause, the element that has it, the property and its
  value, and when the CSS sets it, the rule, the declaration and its
  `file:line`. `src` names the component when the page has React, Vue or
  Svelte source info.
- `fix`: the structural fix for that kind of cause.
- `new: true`: the baseline did not have it; chaos made it. A group without
  `new` breaks with the demo data already.
- `runs`: where it shows, such as `strings@375`.

Open the screenshot of the first run of each group (`<out>/<run>.png`): every
group's tag is drawn over the element it marks, in its severity color.

The full report format is in [references/output.md](references/output.md).

### 3. Fix each group once, at its cause

Change what `cause` names, as `fix` says, in the component that owns it, so
every screen that uses it gets the fix. The usual fix for each cause, with
its CSS and Tailwind, is in
[references/anti-patterns.md](references/anti-patterns.md).

These shortcuts hide a break instead of fixing it, and they are forbidden:

- **Never** put `overflow-x: hidden` on `html`, `body` or a page-wide wrapper
  to hide horizontal overflow. Find the element that escapes and fix it. The
  audit reports this as `masked-overflow`, critical.
- **Never** truncate critical information blindly (money, error messages,
  alerts) with `truncate` or `text-overflow: ellipsis`. Let it wrap cleanly
  (`overflow-wrap: break-word`, `break-words`) or, only if it truly must stay
  on one line, give it an accessible tooltip (`title` or `aria-describedby`,
  or `data-chaos-ignore` for custom JS tooltips). Reported as
  `truncated-critical`.
- **Never** put `overflow-wrap: anywhere` or `word-break: break-all` on the
  page, a form or a row to make long text fit: a short text beside a field
  ("R$", "kg") then shrinks to one letter per line. Put `break-word` on the
  text that is long. Reported as `split-word`.
- **Never** keep a fixed height (`h-[...]`, `height`) on a box of text that
  overflows at 200% zoom or under pseudo-localization. Use `min-height`.
- **Never** swallow an API error silently or leave a button stuck in loading
  with no way out. Catch the failure, show it with a retry, and end the
  loading state in `finally`.

Also: no `!important` to win a specificity fight (a global switch that turns
motion off, such as a `prefers-reduced-motion` reset, is not one), no `display: none` on what
broke at a breakpoint, no shortened test data. Change a design token, or a
component shared outside the screen in question, only after telling the
user.

### 4. Re-audit with the same plan

```sh
node <skill>/scripts/chaos.ts audit http://localhost:5173 --against .chaos/before --out .chaos/after --format text
```

Pass the same `--config` on both runs. A change to steps, clicks or overlays
requires a new baseline. Older reports did not record those settings.

`--against` repeats the earlier plan exactly (target, routes, viewports,
scenarios, seed, ignore list), even where `.chaosrc.json` now says otherwise,
prints the report, then the comparison: `critical 2 → 0 · major 17 → 0`
overall and per run, any `REGRESSION` (a critical or major group the earlier
report did not have, or had at a lower severity), and side-by-side images
`compare-<run>.png` for the runs that changed. `--out` must be another folder
than the one given to `--against`: the audit refuses to write over the
report it compares with. A run skipped this time is listed as `skipped`, and
its earlier groups are not counted as fixed.

The task is done when the re-audit has no regression and no critical or
major group left that was in scope. A fix that clears 375px and breaks
1280px is not done. If a group cannot be fixed now, say which and why.

### 5. Deliver

Report the totals before and after and show the user the most telling
`compare-*.png` (usually `strings@375` or `zoom@375`). Keep it short: what
broke, what was changed, what is left.

## Exit codes

`0` pass · `1` a group at `--fail-on` or worse (`--strict` means major), or a
regression in the comparison · `2` usage or config error · `3` the browser
or the page failed, or a previous group could not be rechecked. A run that errors is never counted as a pass, and a
scenario with nothing to break (no images to fail, no JSON to empty) is
listed as `skipped` with the reason.

## Gotchas

- The page must load with its own data. A screen that needs a click first
  gets `steps` in the config; a page that takes long to fetch gets a
  `waitFor` step.
- `empty`, `empty-fields`, `slow`, `error` and `offline` change only the
  page's fetch and XHR calls. Data rendered on the server cannot be emptied
  from the browser: those runs show `skipped`.
- `slow` and `offline` measure the layout and the messages. Answers out of order,
  a save sent twice, a request that never ends: use `nelcota-slow`.
- `double-click` needs `clicks` in the config, the selectors of buttons that
  submit something.
- `jumps` presses up to 8 kinds of button per viewport, never links or a
  sign-out, and fills the form with made-up values first. What only shows
  after another step (page 2 of a wizard) needs `steps` to get there. A move
  it cannot explain is not reported.
- On a phone width a page wider than the screen widens the layout viewport,
  so the screenshot shows the overflow itself.
- Text over an image gets `contrast-review` (warning): use `nelcota-contrast`
  to measure the pixels and review the result visually.
- To mark an element that may break on purpose (a marquee, a decorative
  layer), give it `data-chaos-ignore` or pass `--ignore <selector>`.

## Without the CLI

`node <skill>/scripts/chaos.ts probe` prints a script to paste into the
DevTools console of any page. Then `__chaosProbe()` measures the page as it
is and draws the tags; `__chaos.mutate('strings')`, `'i18n'`, `'density'` or
`'zoom'` applies a content scenario and `__chaos.undo()` reverts it. Network
scenarios need the CLI.
