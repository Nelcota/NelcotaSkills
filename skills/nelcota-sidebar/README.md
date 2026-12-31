# nelcota-sidebar

Geometry, motion, accessibility and verification for app sidebars. Five CSS
tokens derive every vertical axis and horizontal band—spine, label edge,
trailing column, group rhythm and top bar midline—so a single sidebar, an app
rail plus switching panel, a collapsed icon rail and a mobile drawer all stay
aligned at any density and through every animation.

It is an [Agent Skill](https://agentskills.io): an agent reads `SKILL.md`,
applies the token system and region recipes, and runs `scripts/measure.ts` in a
real Chromium until every density, collapse, reload, keyboard and phone check
passes. The CLI also works standalone in a terminal or in CI.

```
--sb-row 1.75rem: open ✓  loaded behavior ✓  close .sidebar ✓ (33% at 17ms)  closed ✓  closed behavior ✓  reopen .sidebar ✓ (34% at 17ms)  reopened behavior ✓
--sb-row 2rem:    open ✓  loaded behavior ✓  close .sidebar ✓ (34% at 17ms)  closed ✓  closed behavior ✓  reopen .sidebar ✓ (33% at 17ms)  reopened behavior ✓
--sb-row 2.5rem:  open ✓  loaded behavior ✓  close .sidebar ✓ (35% at 17ms)  closed ✓  closed behavior ✓  reopen .sidebar ✓ (33% at 17ms)  reopened behavior ✓
rows with a list ✓ (3 fold on a click, "Reports" opens its page first)
reduced motion ✓
reload ✓
shortcut ✓
phone ✓
PASS
```

## Install as a skill

```sh
npx skills add Nelcota/NelcotaSkills --skill nelcota-sidebar
```

Then ask for it in plain words: "build a collapsible sidebar with a mobile
drawer", "polish the sidebar so the icons and counts line up", "add an app rail
with a switching panel".

## Requirements

- Node 22.18 or later, or Bun. The scripts are TypeScript run directly; there
  is nothing to install or build.
- A Chromium-based browser. It looks for, in order: `--browser`,
  `CHROME_PATH`, a Playwright download, then Chrome, Edge or Chromium
  installed on the system. With none, install one with
  `bunx playwright install chromium`.

## CLI

```sh
node scripts/measure.ts <url|file> [options]
```

| Option | |
|---|---|
| `--toggle <selector>` | Collapse button, or the button that closes the panel |
| `--menu <selector>` | Button that opens the mobile drawer |
| `--shortcut <keys>` | Collapse shortcut, e.g. `ControlOrMeta+B` |
| `--column <selector>` | Column to follow while toggling (repeatable; default `.sidebar`, `.rail`, `.panel`) |
| `--set <key>=<selector>` | Override one entry of `SELECTORS` in `references/measure.md` (repeatable) |
| `--selectors <file>` | JSON file with selector overrides |
| `--rtl` | Measure the page right-to-left (`dir="rtl"`) |
| `--map` | Read an existing sidebar without tokens and suggest the five knobs |
| `--no-persist` | Skip the reload persistence check when state is intentionally not saved |
| `--no-mobile` | Skip the phone drawer check for desktop-only apps |
| `--viewport <w>x<h>` | Desktop viewport (default `1280x800`) |
| `--wait <ms>` | Extra settle time after load for pages that keep updating |
| `--shots <folder>` | Save `open.png`, `closed.png` (2x), and with `--menu`, `phone.png`, `phone-drawer.png` (3x) |
| `--browser <path>` | Chromium executable to launch |

Exit codes: `0` pass, `1` geometry or behavior failure, `2` usage, token or
browser error.

## Example

`examples/app.html` is a complete, zero-dependency reference sidebar built from
the skill's tokens and recipes: collapse to icon rail, pre-paint persistence,
`Ctrl+B` / `⌘B` shortcut, nested items, a row with both a list and a page, counts with collapsed badge dots,
reduced motion, RTL support and a modal mobile drawer with 44px touch targets.

```sh
node scripts/measure.ts examples/app.html --toggle "#collapse-toggle" --menu "#menu-button" --shortcut "ControlOrMeta+B"
node scripts/measure.ts examples/app.html --toggle "#collapse-toggle" --menu "#menu-button" --shortcut "ControlOrMeta+B" --rtl
```

## References

- [references/regions.md](references/regions.md) — CSS for headers, rows, groups, counts, nested items, headings and RTL
- [references/app-rail.md](references/app-rail.md) — App rail beside a switching panel
- [references/collapse.md](references/collapse.md) — Collapsing to an icon rail, pre-paint persistence, shortcuts and resizing
- [references/mobile.md](references/mobile.md) — Modal mobile drawer and 44px touch targets
- [references/frameworks.md](references/frameworks.md) — Tailwind CSS, React and component libraries (shadcn/ui, MUI, Mantine)
- [references/measure.md](references/measure.md) — Measuring script, DevTools snippets and `--map`

## Tests

From the repository root (tests live outside the installed skill folder):

```sh
bun test tools/skill-tests/nelcota-sidebar
```

Unit tests cover the option parser, selector splitting, map knob derivation,
behavior bug checks, keyboard chord parsing, snippet geometry and tab trapping.
The end-to-end test runs `scripts/measure.ts` against `examples/app.html` in a
real Chromium (skipped when none is found).
