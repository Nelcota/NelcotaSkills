# .chaosrc.json

Optional, in the folder the audit runs from (or `--config <file>`). Flags win
over it, and so does the plan of a report given to `--against` (see
[Precedence](#precedence)). Every key is optional; unknown keys are an error, so a typo does not
pass silently.

```json
{
  "url": "http://localhost:5173",
  "routes": ["/", "/billing", "/settings/team"],
  "viewports": [1280, 768, 375, "320x640"],
  "scenarios": ["content", "network", "zoom"],
  "steps": [{ "click": "#accept-cookies" }, { "waitFor": "[data-loaded]" }],
  "clicks": ["#pay-now", "form#invite button[type=submit]"],
  "overlays": ["#account-menu-button"],
  "ignore": [".chart canvas", "[data-marquee]"],
  "seed": 1,
  "failOn": "major"
}
```

| Key | Meaning |
|---|---|
| `url` | the page, a dev server URL or a path relative to the config file |
| `routes` | paths on the same site, each with every viewport and scenario; resolved against `url` like links, so `/billing` starts at the site root and `billing` sits beside the page; never a full URL |
| `viewports` | widths (height picked for the width) or `"WxH"`; default 1280, 768, 375, 320 |
| `scenarios` | groups or scenario names, see [scenarios.md](scenarios.md); default: all |
| `steps` | run after every load, before the scenario: `click`, `hover`, `focus` (a selector), `press` (a key such as `Escape`, `Enter`, `Tab` or a letter), `wait` (ms, up to 60000), `waitFor` (a selector, up to 5s) |
| `clicks` | buttons that submit something, for `double-click` |
| `overlays` | popup triggers to open first, before the ones found on their own |
| `ignore` | selectors to leave out of every check (third-party widgets, canvases) |
| `seed` | seed for the generated content, a whole number from 0 to 4294967295 |
| `failOn` | `critical`, `major`, `warning` or `none`: exit 1 at that level or worse |

## When to write one

- The screen needs a click, a closed banner or a selected tab before its
  content shows: `steps`.
- The page has forms, payments or anything that submits: `clicks`, so double
  submits are tested.
- A menu opens from something that is not a `button[aria-haspopup]`:
  `overlays`.
- The app has several screens worth checking: `routes`.
- CI: `failOn`, and `--no-shots` to keep the job fast.

## Logged-in apps

Do not put credentials in the config. Start Chrome with
`--remote-debugging-port=9222 --user-data-dir=<a folder of its own>` (Chrome
136+ refuses remote debugging on the default profile), sign in in that
window, then `audit --cdp http://127.0.0.1:9222`. With no URL, `--tab
<text>` audits the URL of the open tab that contains the text; without
`--tab` it audits the first open http(s) or file tab, and stops when there
is none instead of auditing a blank page. The audit
runs in a new tab that shares the window's cookies and closes it at the end.

## CI

```sh
node <skill>/scripts/chaos.ts audit http://localhost:4173 --strict --no-shots --out .chaos
```

Exit 1 fails the job on any major or critical group. To fail only on what
a change made worse, keep the last report as an artifact and run
`audit --against <it> --out <another folder>` without `--strict`: exit 1
then means a regression.

## Precedence

Flags win. With `--against`, the earlier report's plan comes next (target,
routes, viewports, scenarios, seed and ignore list), so the re-audit measures
the same runs even after the config changed; `--ignore` adds to its list.
Reuse the same config for steps, clicks and overlays. A mismatch stops the
replay with exit 2. Reports never supply actions to execute. A comparison
with an unchecked group is incomplete and exits 3.
