# nelcota-clicks

For the button that does nothing. It looks like the others, the code has its handler,
and nobody notices until someone clicks: an invisible layer covers it, the link leads
to the page you are already on, the list opens and never closes, or one item in ten
was drawn without its action.

It is an [Agent Skill](https://agentskills.io): instructions, plus a script that opens
the page in a real browser, clicks everything that looks like something to click, and
compares the screen before and after.

## Install as a skill

```sh
npx skills add Nelcota/NelcotaSkills --skill nelcota-clicks
```

Once installed, the agent loads it on its own when you say that something does not
answer, or before a screen goes live. To call it on purpose, ask in plain words
("click everything on this page") or type `/nelcota-clicks` in Claude Code or
`$nelcota-clicks` in Codex.

## Requirements

- Node 22.18 or later, or Bun. The scripts are TypeScript run directly;
  nothing to install or build.
- A Chromium-based browser: `--browser`, `CHROME_PATH`, a Playwright download,
  or Chrome, Edge or Chromium installed. With none,
  `bunx playwright install chromium`.

## What it covers

- **No answer**: buttons, links, cards and rows where a click changes nothing.
- **Only the first time**: a list that opens and never folds back, a menu row that
  stops answering in its own page.
- **A false promise**: the hand cursor on something that is not a button.
- **Nowhere**: links to `#`, to a part that is not on the page, or to an error page.
- **Covered**: something invisible on top, named.

Each click starts from a page freshly loaded. What a click tries to save is held before
it reaches the server, so trying "Delete" deletes nothing.

It does not say whether the answer is the right one, and does not cover actions that
are missing from the screen (nelcota-complete), the keyboard (nelcota-focus), the
geometry of a side menu (nelcota-sidebar) or forms (nelcota-forms).

## References

- [references/fixes.md](references/fixes.md) — The usual causes, with tested code
