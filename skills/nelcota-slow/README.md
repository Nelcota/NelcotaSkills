# nelcota-slow

For the page that works at the desk and fails in the street. On a weak signal
answers take seconds, come out of order, never come, or get lost after the server
already saved. The page then says "no orders" while they load, waits forever, shows
one customer's data under another's name, and saves the same note twice.

It is an [Agent Skill](https://agentskills.io): instructions, plus a script that uses
the page in a real browser, decides what happens to each request, and says what a
person would see go wrong.

## Install as a skill

```sh
npx skills add Nelcota/NelcotaSkills --skill nelcota-slow
```

Once installed, the agent loads it on its own when it builds, reviews or fixes a page
that loads or saves over the network. To call it on purpose, ask in plain words ("try
this page on a bad connection") or type `/nelcota-slow` in Claude Code or
`$nelcota-slow` in Codex.

## Requirements

- Node 22.18 or later, or Bun. The scripts are TypeScript run directly;
  nothing to install or build.
- A Chromium-based browser: `--browser`, `CHROME_PATH`, a Playwright download,
  or Chrome, Edge or Chromium installed. With none,
  `bunx playwright install chromium`.

## What it covers

- **Loading**: what the page says while it waits, when it fails and when no answer
  comes, and whether it can try again.
- **Order**: a late answer that replaces a newer one, in a search or an opened item.
- **Saving**: no answer to the press, the same thing saved twice, typed text lost, a
  change shown as done that never reached the server.
- **Weight**: time to the first content on a phone with one bar, pictures larger than
  they are drawn, a file that holds the whole page back.

Saving and changing write data, so the script refuses to do them outside your own
machine.

It does not cover how the layout holds with extreme content or a failing API
(nelcota-chaos), lists with thousands of items (nelcota-lists) or validation and
autofill (nelcota-forms).

## References

- [references/patterns.md](references/patterns.md) — Tested code for requests, lists, saves with a key, changes and pictures
