# nelcota-chaos

A chaos audit for web interfaces. It opens the page in a real Chromium and
runs it with the content, network and viewport real users bring: 60-character
emails, nine-digit amounts, translations 40% longer, empty lists, blank
fields, APIs that answer 500 or never answer, 320px screens, text at 200%,
menus open, buttons double clicked. It measures what breaks from the
rendered geometry and computed styles, and groups every break by the one
declaration or code path that causes it: rule, file and line.

It is an [Agent Skill](https://agentskills.io): an agent reads `SKILL.md`,
runs the audit, fixes each cause structurally, and audits again with the
same plan until nothing critical or major is left and nothing regressed. The
CLI also works on its own, in a terminal or in CI.

```
total: critical 2 → 0 · major 17 → 0 · warning 1 → 0 · 20 groups fixed
```

## Install as a skill

```sh
npx skills add Nelcota/NelcotaSkills --skill nelcota-chaos
```

Then ask for it in plain words: "what breaks on this screen with real
data?", "stress-test the billing page", "check the dashboard on mobile, at
200% zoom and with the API down".

## Requirements

- Node 22.18 or later, or Bun. The scripts are TypeScript run directly;
  there is nothing to install or build.
- A Chromium-based browser. It looks for, in order: `--browser`,
  `CHROME_PATH`, a Playwright download, then Chrome, Edge or Chromium
  installed on the system. With none, install one with
  `npx playwright install chromium`.

## CLI

```sh
node scripts/chaos.ts audit [url|file|dir] [options]
node scripts/chaos.ts compare <before-dir> <after-dir>
node scripts/chaos.ts probe
```

| Option | |
|---|---|
| `--scenarios <names>` | Groups (`content`, `network`, `a11y`, `interaction`, `viewport`) or scenarios, comma separated |
| `--viewports <widths>` | Such as `1280,768,375,320` (the default) or `1280x720` |
| `--routes <paths>` | Pages to audit, as paths resolved against the URL like links (`/billing` starts at the site root), such as `/,/billing` |
| `--config <file>` | Config file (default `.chaosrc.json` when present) |
| `--cdp <http://host:port>` | Run in a new tab of a running Chrome, with its sign-in |
| `--tab <text>` | With `--cdp` and no URL: audit the URL of the tab that contains this text |
| `--browser <path>` | Chromium executable to launch |
| `--out <dir>` | Report and screenshots (default `.chaos`) |
| `--against <dir>` | Repeat that report's plan over the config (flags still win) and compare with it; `--out` must be another folder |
| `--seed <n>` | Seed for the generated content (default 1) |
| `--ignore <selector>` | Leave matching elements out (repeatable) |
| `--no-shots` | Skip the screenshots |
| `--fail-on <level>` | Exit 1 at `critical`, `major`, `warning` or `none` (default `none`) |
| `--strict` | Same as `--fail-on major` |
| `--allow-writes` | Let POST, PUT, PATCH and DELETE reach the server (local throwaway data only) |
| `--format <json\|text>` | Output on stdout (default `json`; shorthand `--json`) |

Exit codes: `0` pass, `1` findings at `--fail-on` or a regression, `2` usage
or config error, `3` the browser or the page failed.

## Scenarios

| Group | Scenarios |
|---|---|
| `viewport` | `baseline`: the page as is, with contrast, target size, broken images and layout shift |
| `content` | `strings`, `i18n`, `media`, `density` |
| `network` | `empty`, `empty-fields`, `slow`, `error`, `offline`, `double-click` |
| `a11y` | `zoom`, `overlays` |
| `interaction` | `jumps` |

Each runs at every viewport. Details: [references/scenarios.md](references/scenarios.md).

## What it finds

Page overflow (and overflow hidden by `overflow-x: hidden` on the page),
clipped and wrongly truncated text, popups cut by a container, collisions,
controls whose labels wrap, words cut in half ("R$" over two lines), touch
targets under 24px, text under WCAG AA contrast, layout shift, blank empty states, swallowed errors, endless
spinners, white screens, `null` and `undefined` on screen, broken images
with no fallback, double submits, uncaught errors and hydration mismatches.
How each is measured: [references/detectors.md](references/detectors.md).
The fix for each cause: [references/anti-patterns.md](references/anti-patterns.md).

## On signed-in apps

- HTTP writes never reach the server: every POST, PUT, PATCH, DELETE and
  GraphQL mutation is answered by the audit with `200 {}`. Whatever the page
  sends over a WebSocket is dropped.
- Not covered: a GET with a side effect (`/logout`, an unsubscribe link), a
  socket opened inside a worker, WebRTC and WebTransport. The `overlays`,
  `double-click` and `jumps` runs click real buttons, so audit with a test account.
- With `--cdp`, the audit opens its own tab and closes it; the tab you are
  using is never changed. Credentials are never typed or stored.
- The DOM changes happen in the page only; the source is never touched.

## In the browser console

`node scripts/chaos.ts probe` prints a script for the DevTools console. After
pasting it, `__chaosProbe()` measures the page and draws the findings, and
`__chaos.mutate('strings')` (or `'i18n'`, `'density'`, `'zoom'`) applies a
content scenario; `__chaos.undo()` reverts it.

## Example

`examples/saas/index.html` is a small billing dashboard with bugs planted on
purpose, each marked `BUG` in the source; `fixed.html` is the same page with
each fixed at its cause. Its config is `chaosrc.json`, without the leading
dot so it stays visible in the folder; in a project, name it `.chaosrc.json`
and leave out `--config`. From `examples/saas`:

```sh
node ../../scripts/chaos.ts audit --config chaosrc.json --out .chaos/before --format text
node ../../scripts/chaos.ts audit fixed.html --config chaosrc.json --against .chaos/before --out .chaos/after --format text
```

## Tests

From the repository root (tests live outside the installed skill folder):

```sh
bun test tools/skill-tests/nelcota-chaos
```

Unit tests cover the mutators, the network rewrites, the write guard, the
contrast and CLS math, flags, config, merging and exit codes. The end-to-end
tests run the CLI in a real Chromium against the example (skipped when no
browser is found) and check that every planted bug is found by its cause,
that the well-built controls pass, and that the fixed page passes with no
regression.
