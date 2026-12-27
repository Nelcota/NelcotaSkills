---
name: nelcota-contrast
description: >-
  Use when text or icons are hard to read, for any color, theme or legibility
  change: light grey text, text over a photo or gradient, dark mode, WCAG (não
  consigo ler, não enxerga, apagado, cinza claro, some na foto, escurecer,
  contraste). Measures the painted pixels in a real browser and names the CSS to
  change: picking a darker color by eye misses cases.
license: MIT
---

# Nelcota Contrast

Low contrast is the most common accessibility failure on the web, and the one
static tools get wrong where it matters most. They compare the `color` of a
text with the `background-color` of an ancestor, so they skip text over a
photo, a gradient, a blurred panel or a translucent layer, and miss what
`opacity` and a sticky bar on top do to it.

Nelcota Contrast reads pixels. On each screen it captures the page as it is and
again with every glyph made transparent (layout unchanged). Where the two
differ is where the letters are; the second capture is the real background
under each of them, whatever painted it. The text color comes from CSS, with
every ancestor's `opacity` folded in, so antialiased edges never drag the
number down. Then it asks the browser which declaration set the failing color
and which custom property it reads, so the fix lands on the token and every
screen that uses it.

## What it checks

| Rule | What it means | Needs | WCAG |
|---|---|---|---|
| `text` | text on a flat background | 4.5:1, 3:1 at 24px or 18.66px bold | 1.4.3 |
| `text-on-image` | text over an image, gradient or video: the hardest tenth of the letters | same | 1.4.3 |
| `field-text` | the value shown in an input or select | same | 1.4.3 |
| `text-shadow` | uneven contrast behind shadowed text | same | 1.4.3 |
| `placeholder` | `::placeholder`, read from the field's own shadow node | same | 1.4.3 |
| `icon` | the picture of a control with no words (icon buttons, icon fonts) | 3:1 | 1.4.11 |
| `field-edge` | a field's border or fill against what surrounds it, the better of the two | 3:1 | 1.4.11 |
| `picture` | any other image, logo, drawing or QR code that is lost in what is behind it | 3:1 | 1.4.11 |
| `print` | light text of a dark theme on white paper, on pages made to be printed | as `text` | 1.4.3 |

Disabled controls and `inert` content are exempt, as WCAG says. What something
else is painted over (a sticky bar, the backdrop of a modal) is counted as
`covered`, not judged, and two elements that share an area are each judged by
their own letters. A photo that fills its frame is never a `picture` finding. A
logo pale by choice is a `warn`; one nobody can make out is an `issue`.
`--level aaa` asks 7:1 and 4.5:1; failing AAA while passing AA is a `warn`.

How each one is measured, and its limits:
[references/checks.md](references/checks.md).

## Requirements

- Node 22.18 or later (runs the `.ts` scripts directly), or Bun.
- Any Chromium: Chrome, Edge, Chromium or a Playwright download. Found on its
  own; set `CHROME_PATH` or `--browser` to pick one.
- No dependencies to install.

## The loop

Copy this checklist into the work and tick it as you go.

```
- [ ] 1. Baseline: audit, save the report, look at the screenshots
- [ ] 2. Read the findings worst first, causes before elements
- [ ] 3. Fix each finding at its token or rule, with the value it suggests
- [ ] 4. Re-audit, then compare with the baseline
- [ ] 5. Deliver: "issue N → 0" and the before/after screenshots
```

### 1. Baseline

Run from the project folder, with the dev server URL or a file path.
A file path is served over HTTP, so its modules run. An app that needs a build
step still needs its dev server:

```sh
node <skill>/scripts/contrast.ts audit http://localhost:5173 --out .contrast/before --format text
```

It audits a desktop width (1280x800) and a phone (390x844), each in light and
in dark. A dark run that looks the same as light is skipped and says so. Pass
`--viewport <WxH>` or `--scheme light|dark` (both repeatable) to choose. The
scheme is `prefers-color-scheme` only: a theme switched by a class or an
attribute does not follow it, and is opened like any other state (below). Each
run writes `<out>/<run>.png`: the page with every failing element outlined in
pink, tagged with its finding and its ratio. Look at it: a hero, a card footer,
a toolbar of grey icons shows at a glance.

The page is scrolled a screen at a time (8 at most, `--max-screens`).

**States behind a click** (a menu, a modal, a theme button) need an audit of
their own. The page is loaded again for every run, with `--cdp` too, so a menu
you opened by hand is closed by the time it is measured. Say what to click and
what it shows:

```sh
node <skill>/scripts/contrast.ts audit <url> --open '#menu-button' --expect '#menu' --scope '#menu' --out .contrast/menu-before --format text
node <skill>/scripts/contrast.ts audit <url> --open '#theme-toggle' --expect 'html.dark' --out .contrast/dark-before --format text
```

`--open` (repeatable, in order) is a real click on every load. `--expect` has to
be on screen after it, stay there on every screen, and hold something that was
read: if not, the run is an `error` and exits 3, never a clean zero. If the menu
closes on scroll, add `--max-screens 1`. If the control exists at one width
only, pass that `--viewport`. A state that needs a hover, a drag or typing is
not reached: say it was not checked.

### 2. Read the findings

Findings are sorted by severity, then by rule, then by ratio. Each has the
ratio it gets and the one it needs, the colors (`fg` on `bg`, or an image's
darkest…lightest), the elements (`n` in all), the `cause` and the `fix`. Read
the cause first: one token read by five rules is one finding with one fix.
Field reference: [references/output.md](references/output.md).

### 3. Fix at the cause

Every fix changes a value where it is defined, and only there:

| Cause | Fix |
|---|---|
| `color: var(--token)` | set the token to the value in `fix`; it passes on every background in `bg` |
| a literal color in a rule | change that rule, or better, make it read a token |
| `opacity: 0.5 in p.note` | drop the opacity; mute the text with a color that passes |
| `text-on-image` | the scrim in `fix` (a gradient layer under the text), or a solid panel behind it |
| `the browser default style` | the page never styled it: style it (`::placeholder`, field borders) |
| `field-edge` | a border at 3:1, or a fill at 3:1; one is enough |
| `Set the text color where their background is set` | leave the token: it passes elsewhere. Fix the rule, or the code, that sets that background |
| `picture` | `currentColor`, a file for the dark theme, or a light plate; a QR code always gets the plate |
| `print` | the dark theme inside `@media screen`, or the light colors back in `@media print` |

Rules that keep a fix right, in full in
[references/fixes.md](references/fixes.md):

- Change the token in every theme it has. A light token that passes and a dark
  one that fails is the usual way this breaks again.
- A token is read in other places the audit may not have visited. Check its
  uses (`grep -rn -- '--text-muted'`) before changing it, and say so to the user
  when a design token moves.
- The suggested value keeps the hue and changes only lightness. If the brand
  color must stay, change the other side: the background, or add a scrim.
- Never fix with `text-shadow`, `font-weight` or a size bump alone, and never
  by lowering the opacity of an overlay until it looks "fine".

### 4. Re-audit and compare

```sh
node <skill>/scripts/contrast.ts audit http://localhost:5173 --out .contrast/after --format text
node <skill>/scripts/contrast.ts compare .contrast/before .contrast/after
```

`compare` prints `desktop: issue 9 → 0 · warn 0 → 0` per run and lists any
finding the change created, or a warning that became an issue; it exits 1 on
those. It exits 3 as inconclusive when a run failed, when a width or a scheme is
on one side only, or when the audits differ in `--level`, `--scope`,
`--max-screens`, `--open` or `--expect`: audit again with the same flags. A run
that reports `error` measured nothing, so its zero is not a pass.

Stop when no `issue` is left. If the same finding survives two attempts, stop
and show it to the user rather than stacking overrides.

### 5. Deliver

A short message: the line from `compare`, one sentence per finding on what
changed and where (the token and its old and new value), and the before and
after screenshots. One line on what was not checked (states you did not open,
pages behind a login, text inside images, and whatever `notes` lists). Then delete `.contrast/` or add it
to `.gitignore`.

This audit answers for color alone. In a wide accessibility request, keys,
focus and names belong to nelcota-focus, labels and error messages to
nelcota-forms, and hostile content or widths to nelcota-chaos. Where chaos asks
for a review by eye of text over an image, this one measures it.

## Logged-in apps

Chrome 136 and later accept remote debugging only on a separate profile. Start
one, sign in there yourself, then attach:

```powershell
& "$env:ProgramFiles\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9222 --user-data-dir="$env:LOCALAPPDATA\nelcota-chrome"
```

```sh
# macOS: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --remote-debugging-port=9222 --user-data-dir="$HOME/.nelcota-chrome"
# Linux: google-chrome --remote-debugging-port=9222 --user-data-dir="$HOME/.nelcota-chrome"
node <skill>/scripts/contrast.ts audit --cdp http://127.0.0.1:9222 --tab dashboard --format text
```

The audit reloads that tab for each run (use `--open` for what was open) and
restores its viewport and color scheme at the end. The audit answers no dialog of that tab for the user: a `confirm()` gets
Cancel, and if the tab asks before leaving, the audit stops and says it may
hold unsaved changes. Reuse the dedicated browser for the same test account. Run audits one at
a time and use separate ports and profiles for different accounts. Never type the user's password: ask them to sign in.

## In CI

`--fail-on issue` exits 1 when any issue is found (`warn` counts warnings too).
Exit 2 is a usage error or a broken report, and 3 a browser or page error or an
inconclusive compare, so a broken run never passes as clean. Default output is compact JSON; `--format text` for logs.

## Files

- `scripts/contrast.ts`: the CLI. Run it; do not read it to use it.
- `scripts/probe/`: what runs in the page. Read only to debug a measurement.
- `scripts/color/`: contrast math, the PNG reader, the pixel readings and the
  suggested values.
- `scripts/cli/`: the scan, the causes, the report and compare.
- `examples/broken.html`: a pricing page with the usual contrast failures
  planted, in light and dark; `examples/fixed.html` is the same page fixed at
  its tokens, and audits clean.
