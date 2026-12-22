# nelcota-focus

A keyboard audit for web pages that presses real keys. It walks the page with
Tab in a real Chromium, sees in pixels whether each focus ring shows, finds
focus hidden in closed drawers or under sticky bars, tab order that jumps
against the layout, clickable divs and nameless buttons, then opens every
dialog, menu and popover with the keyboard and tests focus in, Tab, the arrows,
Esc and focus return.

It is an [Agent Skill](https://agentskills.io): an agent reads `SKILL.md`,
runs the audit, fixes each finding with the native platform (`<dialog>`,
`popover`, `commandfor`, `focusgroup`, `inert`, `:focus-visible`) and audits
again. The CLI also works on its own, in a terminal or in CI.

```
desktop: issue 12 → 0 · warn 3 → 0
narrow: issue 12 → 0 · warn 3 → 0
```

## Install as a skill

```sh
npx skills add Nelcota/NelcotaSkills --skill nelcota-focus
```

Then ask in plain words: "check this page with the keyboard", "the modal
doesn't work with Tab", "the focus ring disappeared".

## Requirements

- Node 22.18 or later, or Bun. The scripts are TypeScript run directly;
  nothing to install or build.
- A Chromium-based browser: `--browser`, `CHROME_PATH`, a Playwright download,
  or Chrome, Edge or Chromium installed. With none,
  `bunx playwright install chromium`.

## CLI

```sh
node scripts/focus.ts audit <url|file> [options]
node scripts/focus.ts compare <before-dir> <after-dir>
```

| Option | |
|---|---|
| `--viewport <WxH>` | A viewport to audit, repeatable (default 1280x800 and 390x844) |
| `--cdp <http://host:port>` | Audit a tab of a running Chrome instead of launching one |
| `--tab <text>` | With `--cdp`: the tab whose URL contains this text |
| `--browser <path>` | Chromium executable to launch |
| `--out <dir>` | Report and screenshots (default `.focus`) |
| `--no-shots` | Skip the screenshots with the tab order drawn |
| `--opener <selector>` | Also open this control from the keyboard, repeatable |
| `--no-openers` | Skip opening dialogs, menus and popovers |
| `--no-activate` | Skip pressing Enter and Space on controls built by hand |
| `--remove <selector>` | Press this control and check where focus goes once its item is gone, repeatable. It deletes for real |
| `--setup <selector>` | With `--remove`: press this first, to bring an item to the page, repeatable |
| `--confirm <selector>` | With `--remove`: press this after it, when the page asks first, repeatable |
| `--scope <selector>` | Only look for unreachable controls inside this element |
| `--max-stops <n>` | Tab presses to follow at most (default 200) |
| `--fail-on <none\|issue\|warn>` | Exit 1 when findings reach this level |
| `--format json\|text` | Output on stdout (default `json`; `--json` is a shortcut) |

Opening a control presses Enter on the real page, and a control built by hand
gets Enter and Space: audit a dev or test environment, not production data.

`compare` exits 3 when the two audits did not cover the same widths and options:
a phone left out is not a fix.

## Example

`examples/broken.html` is a settings page with the keyboard failures that
generated UIs ship most: `:focus { outline: none }`, an off-screen drawer still
in the tab order, a cookie bar over the last links, a sticky header over the
first ones on the way back, an FAQ whose closed answers keep their links in the
tab order, clickable plan cards made of divs, a `role="button"` that no key
works, an icon button with no name, buttons reordered by `row-reverse`, a
hand-made menu and a hand-made modal. `examples/fixed.html` is the same page
fixed with native features, and audits clean. The page stores nothing: its
fields are not in a form, so nelcota-forms has something to say about it.

```
$ node scripts/focus.ts audit examples/broken.html --format text --viewport 1280x800
1280x800: 12 issue · 3 warn · 22 tab stops (complete)
  F1 issue no-ring           12 el  WCAG 2.4.7
     cause: :focus { outline: none } in inline <style>
  F2 issue hidden-focus      4 el  WCAG 2.4.7
     cause: html > body > nav.drawer (transform: matrix(1, 0, 0, 1, -280, 0))
  F3 issue hidden-focus      1 el  WCAG 2.4.7
     cause: main > section.faq > div.answer (overflow: hidden, 0px tall)
  F4 issue obscured          5 el  WCAG 2.4.11
     cause: html > body > div.cookies (position: fixed, 80px tall)
  F5 issue obscured          1 el  WCAG 2.4.11
     cause: html > body > header.topbar (position: sticky, 64px tall), going back with Shift+Tab
  F6 issue unreachable       3 el  WCAG 2.1.1
  F7 issue no-key-action     1 el  WCAG 2.1.1
     cause: it handles the click, but neither Enter nor Space
  F8 issue no-name           1 el  WCAG 4.1.2
  F9 issue no-focus-in       1 el  WCAG 2.4.3   (#account-menu)
  F10 issue no-focus-in      1 el  WCAG 2.4.3   (#delete-modal)
  F11 issue trap-leak        1 el  WCAG 2.4.3
  F12 issue no-escape        2 el  APG practice, not WCAG
  F13 warn  order            1 el  WCAG 2.4.3
     cause: main > section > div.actions { flex-direction: row-reverse }
  F14 warn  no-arrows        1 el  APG practice, not WCAG
  F15 warn  handmade-modal   1 el  APG practice, not WCAG
```

(Shortened: each finding also lists its elements and its fix.)

## CI

Exit codes: 0 passed, 1 findings over the limit, 2 usage error or a broken
report, 3 browser or page error, a removal that could not be tried, or an
inconclusive `compare`. A run that could not be measured never passes.

The path below is where Claude Code installs the skill (`.claude/skills/`);
Codex and most other agents install it in `.agents/skills/`.

```yaml
- run: bunx playwright install --with-deps chromium-headless-shell
- run: bun run preview & sleep 3
- run: node .claude/skills/nelcota-focus/scripts/focus.ts audit http://localhost:4173 --fail-on issue --format text
```

## Tests

From the repository root (tests live outside the installed skill folder):

```sh
bun test tools/skill-tests/nelcota-focus
```
