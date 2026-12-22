---
name: nelcota-focus
description: >-
  Audits and fixes keyboard and focus behavior in a real browser by pressing
  real keys: walks the page with Tab, sees in pixels whether each focus ring
  shows, finds focus hidden in closed drawers or under sticky bars, tab order
  that jumps against the layout, clickable divs the keyboard cannot reach and
  nameless buttons, then opens every dialog, menu and popover from the keyboard
  to check focus in, Tab containment, arrow keys, Esc and focus return, and can
  delete a list item to see where focus goes. Fixes with the native platform
  (dialog, popover, commandfor, focusgroup, inert, :focus-visible) instead of
  hand-made traps. Use when the user asks for a keyboard, focus, tab order or
  accessibility pass, says a modal or menu does not work with the keyboard, the
  ring is gone, or focus gets lost, also after deleting a row or a cart item.
  Not for color contrast in general, alignment or redesigns.
license: MIT
---

# Nelcota Focus

A keyboard user sees one thing at a time: the element with focus. When its
ring is gone, when it sits under a sticky bar or inside a closed drawer, when
Tab jumps backwards, or when a modal lets focus slip out behind it, the page is
broken for them even though it looks fine with a mouse. Static linters cannot
see any of this: it only shows when keys are pressed.

Nelcota Focus presses them. It walks the page with real Tab presses in a
Chromium, captures the area of each stop with and without focus to see whether
anything changes on screen, asks the browser for the accessible name, then
opens each dialog, menu and popover with Enter and tests it with Tab, the
arrows and Esc, and presses Enter and Space on every control built by hand.
Findings with one cause are one finding: a single
`:focus { outline: none }` that removes the ring from fourteen buttons is one
thing to fix.

## What it checks

| Rule | What a keyboard user meets | WCAG |
|---|---|---|
| `no-ring` | focus moves and nothing on screen changes | 2.4.7 |
| `hidden-focus` | focus goes into something not drawn: a closed drawer, a collapsed panel | 2.4.7 |
| `obscured` | the focused element is under a sticky header, a cookie bar, a fixed footer, going forward or back with Shift+Tab | 2.4.11 |
| `sideways` | focus scrolls the page sideways (warn) | 1.4.10 |
| `clipped-ring` | a container cuts a focus outline or solid shadow ring (warn if partly visible, issue if lost) | 2.4.7 |
| `order` | Tab goes backwards against the layout, with the CSS that reorders it (warn) | 2.4.3 |
| `positive-tabindex` | `tabindex` above 0 forces an order of its own | 2.4.3 |
| `unreachable` | it handles a click and Tab never reaches it (`warn` when only an ancestor handles it) | 2.1.1 |
| `no-key-action` | Tab reaches a hand-made control, and neither Enter nor Space works it | 2.1.1 |
| `no-name` | a screen reader reads only "button" | 4.1.2 |
| `stuck`, `trap` | Tab stops moving, or cycles among a few stops | 2.1.2 |
| `no-keyboard-open` | Enter on an opener does nothing | 2.1.1 |
| `no-focus-in` | a modal or menu opens and focus stays behind | 2.4.3 |
| `trap-leak` | Tab leaves an open modal for the page behind it | 2.4.3 |
| `no-escape` | Esc does not close it | APG |
| `focus-lost` | it closes and focus falls to the page instead of the opener | 2.4.3 |
| `removal-lost` | an item is removed and focus falls to the page; issue when the next Tab also goes back, else `warn` (only with `--remove`) | 2.4.3 |
| `no-arrows` | a menu ignores the arrow keys (warn) | APG |
| `handmade-modal` | a `div` with `role="dialog"` where `<dialog>` does it all (warn) | APG |

A visible ring and a working key are two checks: a `div` can pass the first and
fail the second. **APG** rules come from the ARIA Authoring Practices, the
behavior people expect of a menu or a modal; WCAG does not require them, so never
report one as a WCAG failure.

How each one is measured, and its false positives:
[references/checks.md](references/checks.md).

## Requirements

- Node 22.18 or later (runs the `.ts` scripts directly), or Bun.
- Any Chromium: Chrome, Edge, Chromium or a Playwright download. Found on its
  own; set `CHROME_PATH` or `--browser` to pick one.
- No dependencies to install.

## The loop

Copy this checklist into the work and tick it as you go.

```
- [ ] 1. Baseline: audit, save the report, look at the screenshot
- [ ] 2. Lists with a remove button: audit again with --remove, on test data
- [ ] 3. Read the findings worst first
- [ ] 4. Fix each finding at its cause, with the native platform
- [ ] 5. Re-audit with the same flags, then compare with the baseline
- [ ] 6. Deliver: "issue N → 0" and the before/after screenshots
```

### 1. Baseline

Run from the project folder, with the dev server URL or a file path:

```sh
node <skill>/scripts/focus.ts audit http://localhost:5173 --out .focus/before --format text
```

It audits a desktop width (1280x800) and a narrow one (390x844), the layout a
keyboard user gets at 400% zoom, where drawers and menus change. Pass
`--viewport <WxH>` (repeatable) for other widths. Each run writes
`<out>/<viewport>.png`: the page with every tab stop numbered in order, pink
where the stop has a finding. Look at it first: a jump, a gap or a stop off the
edge of the page shows there at a glance.

Openers are found by their markup (`commandfor`, `popovertarget`,
`aria-haspopup`, `aria-expanded`). An opener with none of these (a button whose
click handler shows a modal) is invisible to the audit: read the code for
buttons that open an overlay, pass each with `--opener <selector>` (repeat the flag for
several) on every audit, before and after, and give it `commandfor` when you fix it. Opening uses
Enter on the real page, and hand-made controls (`role="button"` on a `div`) get
Enter and Space, whatever they do, so point the audit at a dev or test
environment, never at production data. `--no-activate` skips the second,
`--no-openers` the first.

### 2. Items that can be removed

The button that removes a row, a cart line or a file leaves the page with its
item, and focus falls to the page unless the code moves it. The audit does not
press these on its own, since pressing deletes: it names the ones it sees as
`not tried`. Also read the code for removals that are not on screen yet (an
empty cart, a closed tab) or have another name (a `−` that takes the last unit).
On test data only, make the baseline with them:

```sh
node <skill>/scripts/focus.ts audit http://localhost:5173 --out .focus/before --format text \
  --setup "#products li:nth-child(1) button" --setup "#products li:nth-child(2) button" \
  --remove "#cart .remove"
```

- `--setup` is pressed first, in order, on every fresh page. Bring four items when
  you can: with fewer, staying in place and being sent back look the same.
- `--confirm` is pressed after it, when the page asks in its own dialog
  (`--confirm "#confirm .yes"`); a browser `confirm()` is accepted alone.
- It removes the last item, then up to three from the top, at each width. Items
  deleted on a server stay deleted: seed enough, or pass one `--viewport`.
- `not proven` means the removal could not be made (exit 3). Fix the selectors;
  it is not a pass. When no key press can bring an item (a file upload), test on
  a temporary copy that starts with some, or check by hand and say so.

### 3. Read the findings

Findings come sorted by severity (`issue`, then `warn`), then by rule. Each
says which elements (`els`, `n` in all), the `cause` when one was found (the
CSS rule, the hiding element, the bar on top, the reordering declaration) and
the `fix`. Field reference: [references/output.md](references/output.md).

### 4. Fix at the cause, native first

The modern fix deletes code. The browser now does what hand-made focus
management used to do, and does it right:

| Finding | Fix |
|---|---|
| `no-ring` | `:focus-visible { outline: 2px solid …; outline-offset: 2px }`; delete the rule in `cause` |
| `hidden-focus` | `inert` on the closed panel (or `hidden`, or make it a popover) |
| `obscured` | `scroll-padding-top/bottom` on `html` = the bar height (per width, when the bar wraps on phones); `padding-bottom` on the page under a bottom bar |
| `sideways` | `min-width: 0` on the grid or flex child that grew, or `overflow-x: auto` on the row itself |
| `clipped-ring` | negative `outline-offset` on those controls, or padding on the container |
| `order`, `positive-tabindex` | move the element in the DOM; drop `order`, `*-reverse`, `tabindex > 0` |
| `unreachable`, `no-key-action` | `<button type="button">` or `<a href>` |
| `no-name` | visible text, or `aria-label` on an icon-only button |
| modal findings | `<dialog>` opened by `<button command="show-modal" commandfor="id">`; `closedby="any"` for click outside |
| `removal-lost` | focus the same button on the next item, else the previous one, else the heading or empty message, and ignore a held Enter; [pattern](references/native.md#removed-items) |
| menu findings | `<div popover>` opened by `command="toggle-popover"`, `autofocus` on the first item, `focusgroup="menu"` |

Rules that keep a fix modern and correct, in full in
[references/native.md](references/native.md):

- Never two systems at once: no focus trap, `inert` toggling or Esc handler on
  a native modal `<dialog>`, no roving tabindex next to a native `focusgroup`.
- Features not yet everywhere (`focusgroup`, `closedby`, `interestfor`) are
  feature-detected; their fallback loads only where they are missing.
- In React, pass the new attributes as they are (`commandfor`, `command`,
  `focusgroup`) and call `showModal()` through a ref. Do not replace them with
  state and effects.
- Do not hide the ring for mouse users with `:focus { outline: none }`:
  `:focus-visible` already shows it only for the keyboard.
- Changing an opener's markup or a shared component changes every screen that
  uses it: say so to the user first.

### 5. Re-audit and compare

```sh
node <skill>/scripts/focus.ts audit http://localhost:5173 --out .focus/after --format text
node <skill>/scripts/focus.ts compare .focus/before .focus/after
```

`compare` prints `desktop: issue 9 → 0 · warn 3 → 0` per run and lists any
finding the fix created, or a warning that became an issue; it exits 1 on those.
It exits 3 as inconclusive when a run failed, when a width is on one side only,
or when the audits differ in `--scope`, `--max-stops`, `--opener`,
`--no-openers`, `--no-activate` or the `--remove` flags, or when a removal was
not proven: audit again with the same flags. A run that
reports `error` measured nothing, so its zero is not a pass.

Stop when no `issue` is left. If the same finding survives two attempts, stop
and show it to the user rather than stacking workarounds.

### 6. Deliver

A short message: the line from `compare`, one sentence per finding on what
changed and where, and the before and after screenshots. One line on what was
not checked (a page behind a login, an opener without markup, a removal that
could not be tried). Then delete `.focus/` or add it to `.gitignore`.

This audit answers for the keyboard. In a wide accessibility request, contrast
belongs to nelcota-contrast, labels and error messages to nelcota-forms (a field
can be reached and named here and still show no visible label), and hostile
content or widths to nelcota-chaos.

## Logged-in apps

Chrome 136 and later accept remote debugging only on a separate profile. Start
one, sign in there yourself, then attach:

```powershell
& "$env:ProgramFiles\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9222 --user-data-dir="$env:LOCALAPPDATA\nelcota-chrome"
```

```sh
# macOS: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --remote-debugging-port=9222 --user-data-dir="$HOME/.nelcota-chrome"
node <skill>/scripts/focus.ts audit --cdp http://127.0.0.1:9222 --tab dashboard --format text
```

The audit reloads that tab between openers and restores its viewport at the
end. Reuse the dedicated browser for the same test account. Run audits one at
a time and use separate ports and profiles for different accounts. Never type the user's password: ask them to sign in.

## In CI

`--fail-on issue` exits 1 when any issue is found (`warn` counts warnings too).
Exit 2 is a usage error or a broken report, and 3 a browser or page error or an
inconclusive compare, so a broken run never passes as clean. Default output is compact JSON; `--format text` for logs.

## Files

- `scripts/focus.ts`: the CLI. Run it; do not read it to use it.
- `scripts/probe/`: what runs in the page. Read only to debug a measurement.
- `scripts/cli/`: the Tab walk, the openers, the report and compare.
- `examples/broken.html`: a settings page with the usual keyboard failures
  planted; `examples/fixed.html` is the same page fixed with native features.
