# nelcota-contrast

A contrast audit for web pages that reads the pixels on screen. It captures
each screen twice in a real Chromium, with and without the glyphs, so the
background under every letter is what the page really paints: a photo, a
gradient, a blurred panel, a translucent layer, a sticky bar on top. Then it
checks text, placeholders, field values, icon-only buttons, field borders, logos
and QR codes against WCAG, in light, dark and print, and finds the CSS token
behind each failing color.

It is an [Agent Skill](https://agentskills.io): an agent reads `SKILL.md`,
runs the audit, sets each failing token to the value it suggests (the nearest
color of the same hue that passes on every background it sits on, or the scrim
that makes text over an image readable) and audits again. The CLI also works on
its own, in a terminal or in CI.

```
desktop: issue 9 → 0 · warn 0 → 0
desktop-dark: issue 8 → 0 · warn 0 → 0
```

## Install as a skill

```sh
npx skills add Nelcota/NelcotaSkills --skill nelcota-contrast
```

Then ask in plain words: "check the contrast of this page", "the grey text is
too light", "the title disappears over the photo", "dark mode looks washed
out".

## Requirements

- Node 22.18 or later, or Bun. The scripts are TypeScript run directly;
  nothing to install or build.
- A Chromium-based browser: `--browser`, `CHROME_PATH`, a Playwright download,
  or Chrome, Edge or Chromium installed. With none,
  `bunx playwright install chromium`.

## CLI

```sh
node scripts/contrast.ts audit <url|file> [options]
node scripts/contrast.ts compare <before-dir> <after-dir>
```

| Option | |
|---|---|
| `--viewport <WxH>` | A viewport to audit, repeatable (default 1280x800 and 390x844) |
| `--scheme <light\|dark>` | A color scheme to audit, repeatable (default light, and dark when the page has one) |
| `--level <aa\|aaa>` | WCAG level for text (default `aa`) |
| `--cdp <http://host:port>` | Audit a tab of a running Chrome instead of launching one |
| `--tab <text>` | With `--cdp`: the tab whose URL contains this text |
| `--browser <path>` | Chromium executable to launch |
| `--out <dir>` | Report and screenshots (default `.contrast`) |
| `--no-shots` | Skip the screenshots with the findings drawn |
| `--scope <selector>` | Only audit inside this element |
| `--open <selector>` | Click this on every load before measuring, repeatable, in order; needs `--expect` |
| `--expect <selector>` | What has to be on screen while it is measured, such as the menu `--open` shows |
| `--max-screens <n>` | Screens to scroll through at most (default 8) |
| `--fail-on <none\|issue\|warn>` | Exit 1 when findings reach this level |
| `--format json\|text` | Output on stdout (default `json`; `--json` is a shortcut) |

A menu, a modal or a class-based theme is closed again by the reload each run
starts with. `--open '#menu-button' --expect '#menu'` opens it every time, and
the run fails if it is not there while the page is read.

`compare` exits 3 when the two audits did not cover the same widths, schemes and
options: a phone left out is not a fix.

The audit tab bypasses the page's Content Security Policy for its own length,
so it can add the styles it measures with.

## Example

`examples/broken.html` is a pricing page with the contrast failures generated
UIs ship most, in light and dark: a muted grey token read by five rules, a pale
link color, notes faded with `opacity`, white on a bright green badge, hero copy
over a gradient that runs into light blue, a pale placeholder, grey icon-only
buttons and hairline field borders. `examples/fixed.html` is the same page
fixed at its tokens, and audits clean. The pages are demos of color only: their
fields send nothing, so nelcota-forms has something to say about them.

```
$ node scripts/contrast.ts audit examples/broken.html --format text --viewport 1280x800 --scheme light
1280x800: 9 issue · 0 warn · 29 checked · 0 covered · 2 screens
  F1 issue text          1.43:1 of 4.5:1  3 el  WCAG 1.4.3
     cause: opacity: 0.45 in p.note
  F2 issue text          2.27:1 of 4.5:1  1 el  WCAG 1.4.3
     cause: color: rgb(255, 255, 255) in .badge in inline <style>:51
  F3 issue text          2.39:1 of 4.5:1  5 el  WCAG 1.4.3
     cause: color: var(--text-muted) in .intro in inline <style>:46, and 2 more rules reading it
     fix: --text-muted #a1a1aa → #707078 (4.58:1)
  F4 issue text          2.54:1 of 4.5:1  2 el  WCAG 1.4.3
     cause: color: var(--link) in a in inline <style>:33
  F5 issue text-on-image 2.8:1 of 4.5:1  1 el  WCAG 1.4.3
     fix: a scrim of rgb(0 0 0 / 25%) between the image and the text reaches 4.5:1
  F6 issue text-on-image 2.87:1 of 3:1  1 el  WCAG 1.4.3
  F7 issue placeholder   1.73:1 of 4.5:1  1 el  WCAG 1.4.3
     cause: color: rgb(196, 196, 200) in .search::placeholder in inline <style>:39
  F8 issue icon          1.47:1 of 3:1  2 el  WCAG 1.4.11
  F9 issue field-edge    1.26:1 of 3:1  2 el  WCAG 1.4.11
     cause: border: 1px solid var(--line) in .search in inline <style>:38, and 1 more rule reading it
```

(Shortened: each finding also lists its colors, its elements and its fix.)

## CI

Exit codes: 0 passed, 1 findings over the limit, 2 usage error or a broken
report, 3 browser or page error, or an inconclusive `compare`. A run that could not be measured never passes.

The path below is where Claude Code installs the skill (`.claude/skills/`);
Codex and most other agents install it in `.agents/skills/`.

```yaml
- run: bunx playwright install --with-deps chromium-headless-shell
- run: bun run preview & sleep 3
- run: node .claude/skills/nelcota-contrast/scripts/contrast.ts audit http://localhost:4173 --fail-on issue --format text
```

## Tests

From the repository root (tests live outside the installed skill folder):

```sh
bun test tools/skill-tests/nelcota-contrast
```
