---
name: nelcota-inkline
description: >-
  Use when something on a screen looks off, crooked, uneven or not centered: a
  header that does not match its columns, a button lower than its field, an icon
  beside text, irregular spacing (torto, desalinhado, não bate, mais baixo,
  espaçamento). Measures the drawn ink in a real browser: reading the CSS misses
  these. For a side menu use nelcota-sidebar.
license: MIT
---

# Nelcota Inkline

People do not see CSS boxes, they see what is drawn: the letters of a label,
the frames of icons in a column, and the actual strokes and visual weight of an
icon inside a button or avatar. Two rows can look crooked because a row adds a
3px border, a table header uses a different padding token, or an SVG's drawing
sits off-center inside its 24px box. Inkline measures text ink (`label-x`,
`label-end`, `center-y`), icon frames (`icon-x`), and SVG ink + visual centroids
(`box-center`) in a real browser, compares each element with the peers that
share its line, and names the CSS declaration that moved it.

It is a linter with a closed loop: measure, diagnose from the top down, fix
once at the root, measure again.

## What it checks

Each axis compares an element with the peers of its group (at least three
elements less than 6px apart and in the same stretch of the page; lines 6px or more apart are deliberate). The truth is the value most peers share,
never an average, so one outlier cannot drag the line.

| Axis | The line it checks |
|---|---|
| `icon-x` | the center of every icon in a column |
| `label-x` | the left edge of the first letter of every label, and the fill of a chosen tab or filter |
| `label-end` | the right edge of right-aligned text, such as amounts |
| `trail-x` | the right edge of trailing badges, counts and chevrons |
| `center-y` | an icon against the cap height of the label beside it, and a button against the field beside it |
| `box-center` | an icon inside its own square button or avatar |

One case is judged past 6px: a filled tab, filter or button whose words are on
the line while its fill starts before it, out of line with the field or card
nearest to it. The rows of a menu, drawn wider than their words on purpose,
are left alone.

Deviations of 0.75px or less are ignored. Up to 2px is a `warn`; 2px or more
is a `miss`, judged on the delta as reported, to the hundredth. An icon whose
ink is off center but whose visual weight (centroid) is centered is
`optical`: deliberate compensation, such as a play triangle nudged right.
Leave it alone. See [references/axes.md](references/axes.md) for how each
axis is measured.

## Requirements

For multiple audits of the same app, reuse one dedicated test profile and
its existing CDP port. Run one audit at a time. Use separate ports and
profiles for different accounts or trust boundaries.


- Node 22.18 or later (runs the `.ts` scripts directly), or Bun.
- Any Chromium: Chrome, Edge, Chromium or a Playwright download. Found on its
  own; set `CHROME_PATH` or `--browser` to pick one.
- No dependencies to install.

## The loop

Copy this checklist into the work and tick it as you go.

```
- [ ] 1. Baseline: audit every breakpoint, save the report
- [ ] 2. Read the clusters top down
- [ ] 3. Fix each cluster once, at its level
- [ ] 4. Re-audit, then compare with the baseline
- [ ] 5. Deliver: "N misses → 0" and the before/after screenshot
```

### 1. Baseline

Run the audit from the project folder. Use the dev server URL, a file path,
or `--cdp` for a page behind a login (see below).

```sh
node <skill>/scripts/inkline.ts audit http://localhost:5173 --out .inkline/before --format text
```

If the project has an `.inklinerc.json`, it supplies the URL, breakpoints and
states (menus open, hover, dark mode). For a quick single-width check, pass
`--viewport <WxH>` (e.g. `--viewport 390x844`). If there is no config and the
screen changes between phone and desktop, create one first:
[references/config.md](references/config.md).

The report lands in `<out>/report.json` with a 2x screenshot per run, drawn
over with the measured lines and each cluster's tag. Look at the screenshot:
it shows at a glance what the numbers mean.

### 2. Read the clusters top down

Every finding is grouped by its **root cause**: findings moved by the same
declaration are one cluster, however many elements and axes they touch.
Clusters come sorted by severity, then by how many elements they move.

Each cluster says:

- `cause`: the element, the property, its value and the value its peers
  have, and (in a browser launched or attached by the CLI) the CSS rule, the
  full declaration and its file and line.
- `fix`: the level to fix it at.
- `partial: true`: no single declaration explains the whole delta. Inspect
  before editing.

Work by level, highest first, because one fix higher up often clears several
clusters below it:

1. **token**: a design token whose own value is off the spacing scale. Do
   not change it on your own: ask first, since every use of it moves.
2. **component**: a variant or state class (such as `.is-active`), or a value
   every instance shares. Fix the component's CSS once.
3. **container**: a wrapper with no peers of its own, such as a footer with
   extra padding. Fix the wrapper.
4. **local**: one instance, usually an inline style or a one-off class.
   Remove the override rather than adding another.

The field reference is in [references/output.md](references/output.md).

### 3. Fix each cluster once

Change the declaration the cluster names, at its level, to the value its
peers have, or remove it so the shared rule applies. Then check the fix
against the guardrails, in full in
[references/guardrails.md](references/guardrails.md):

- No new magic numbers. Use the project's tokens or the spacing scale the
  report detected (`scale.base`).
- No negative margins, `translate` or `position: relative` nudges to move
  something into line. They hide the cause and break at the next breakpoint.
- An active or selected state must not shift its content: draw borders as
  `box-shadow: inset` or reserve the width on every state.
- To center an icon with text, prefer `align-items: center` and, for the
  last pixel, `text-box: trim-both cap alphabetic` on the label.
- Leave `optical` findings alone.
- Never change a token, or a shared component used elsewhere, without saying
  so to the user first.

### 4. Re-audit and compare

Audit again with the same flags into another folder, then compare:

```sh
node <skill>/scripts/inkline.ts audit http://localhost:5173 --out .inkline/after --format text
node <skill>/scripts/inkline.ts compare .inkline/before .inkline/after
```

Counts describe individual measurements. Each cluster shows its highest
severity, so a miss can include a warning. The browser may compute a
different spelling from the authored declaration shown after the arrow.

`compare` prints `miss 12 → 0 · warn 1 → 0 · optical 1 → 1` per run, lists any new cluster,
writes `compare-<run>.png` beside the after report, and exits 1 if a fix
created a new miss anywhere (a new cluster, or a warn pushed into a miss). A fix that clears one breakpoint and breaks
another is not done: audit every configured breakpoint, not only the one you
fixed.

If a run reports `error` (the page answered an HTTP error, showed nothing to
measure, or a step failed), fix that first: an errored run measured nothing,
so its zero is not a pass, and `compare` exits 3 on it.

Stop when there are no misses, but do not call the page aligned on that alone:
zero misses covers the axes above, on the pages, widths and states you audited.
Look at the screenshot of each page, and read the CSS you touched for a neighbor
with the same mistake. What you find by eye needs a cause you can name, like any
other miss. A step of 6px or more that a class or a token asks for (a highlight
card with more padding, an indented child row) is the design: leave it as it is
and mention it to the user.

A remaining `warn` without a cause usually comes from font metrics; the report
gives the hint. If a miss remains after two attempts at the same cluster, stop
and show the user the cluster rather than stacking overrides.

### 5. Deliver

End with a short message: the line from `compare` (`desktop: miss 12 → 0`),
one sentence per cluster on what was changed and where, and the
`compare-<run>.png` screenshot. No long report, but one line on anything left
unchecked (a breakpoint or state not audited, a page behind a login). Once the user has seen the
result, clean up `.inkline/` (or ensure it is ignored in `.gitignore`) so
temporary reports and screenshots do not pollute the repository.

## Logged-in apps

For a page behind a login, audit the tab the user already has open. Chrome
136 and later only accept remote debugging on a separate profile, so start a
separate Chrome with its own profile, sign in there once, then attach:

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
node <skill>/scripts/inkline.ts audit --cdp http://127.0.0.1:9222 --tab dashboard
```

`--tab` picks the tab whose URL contains the text. Given a URL instead, it
picks a tab already on that site and never takes over another tab. Without a
URL, Inkline audits the live tab in place (reloading the base URL only between
scenarios that navigated or ran interactive steps). Breakpoints and scenarios
still apply; add `--overlay` to leave the lines drawn in the tab for the user
to see, measured again at the tab's own size once its viewport is restored.
The audit answers no dialog of that tab for the user: a `confirm()` gets
Cancel, and if the tab asks before leaving, the audit stops and says it may
hold unsaved changes.
Never type the user's password: ask them to sign in.

## In the browser console

`node <skill>/scripts/inkline.ts probe` prints a script to paste in DevTools.
Then `__inkline.run({ overlay: true })` draws the lines and returns the same
clusters (without the CSS rule and file, which need the CLI), and
`__inkline.clear()` removes the overlay.

## In CI

`--fail-on <none|miss|warn>` sets the failure threshold (`--fail-on-miss` is
`miss`, `--strict` is `warn`). Default output is compact JSON (`--format json`
or `--json`); use `--format text` for terminal logs. Exit 2 is a usage or
config error and 3 a browser or page error, so a broken run never passes as
clean. Example workflows are in the [README](README.md#ci).

## Files

- `scripts/inkline.ts`: the CLI. Run it; do not read it to use it.
- `scripts/probe/`: what runs in the page. Read only to debug a measurement.
- `scripts/cli/`: browser driver, config, report and compare.
- `examples/saas.html`: a dashboard with six planted errors and two controls;
  `saas-fixed.html` is the same screen fixed. Use them to see the output.
