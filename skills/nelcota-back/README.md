# nelcota-back

A check for coding agents: does the screen survive Back, reload, a shared link,
and Back on a phone with a drawer open? Agents know how to fix these when
someone complains. This skill makes them look before anyone does, when building
a screen and when reviewing it.

It is an [Agent Skill](https://agentskills.io): instructions, plus a script that
takes these trips in a real browser and says what the screen forgot.

## Install as a skill

```sh
npx skills add Nelcota/NelcotaSkills --skill nelcota-back
```

Once installed, the agent loads it on its own when it builds or reviews a screen
with search, filters, sorting, pagination, tabs, a list that opens a detail, a
modal or a drawer. To call it on purpose, ask in plain words ("does this page
survive Back?") or type `/nelcota-back` in Claude Code or `$nelcota-back` in
Codex.

## Requirements

- Node 22.18 or later, or Bun. The scripts are TypeScript run directly;
  nothing to install or build.
- A Chromium-based browser: `--browser`, `CHROME_PATH`, a Playwright download,
  or Chrome, Edge or Chromium installed. With none,
  `bunx playwright install chromium`.

## What it covers

- **What to keep**: one table for what belongs in the URL, what only Back must
  restore, what Back should close, and what to leave alone.
- **How to keep it**: the URL as the only source, typing that does not fill the
  history, scroll restored after the list arrives, overlays with one history
  entry, and filters inside a drawer that are not undone when it closes.
- **How to check it**: seven trips in a real browser, with the back/forward
  cache off so it does not hide the bugs. The script takes six; a choice made
  inside an overlay is checked by hand.

It does not cover data lost after a failed form submit: that is the
nelcota-forms skill.

## References

- [references/patterns.md](references/patterns.md) — Tested code for the URL, scroll and overlays, and what React Router, TanStack Router and Next.js offer
