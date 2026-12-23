# nelcota-complete

For the actions that a request never mentions and everybody ends up needing: fix
the tag that was typed wrong, delete it from every order at once, tick thirty rows
instead of opening thirty, give up without saving. Agents build the main thing
well and leave the rest out.

It is an [Agent Skill](https://agentskills.io): instructions, plus a script that
presses the buttons in a real browser and says which ones do not do what they
promise.

## Install as a skill

```sh
npx skills add Nelcota/NelcotaSkills --skill nelcota-complete
```

Once installed, the agent loads it on its own when it creates, changes or finishes
a screen where people keep things. To call it on purpose, ask in plain words ("what
is missing on this screen?") or type `/nelcota-complete` in Claude Code or
`$nelcota-complete` in Codex.

## Requirements

- Node 22.18 or later, or Bun. The scripts are TypeScript run directly;
  nothing to install or build.
- A Chromium-based browser: `--browser`, `CHROME_PATH`, a Playwright download,
  or Chrome, Edge or Chromium installed. With none,
  `bunx playwright install chromium`.

## What it covers

- **What is missing**: the life of every kind of thing on the screen, the ones
  the request brought along included: create, see, fix, remove, and what happens
  to whoever uses it.
- **What not to add**: actions a rule forbids, and new features nobody is stuck
  without.
- **What does not work**: select all, search, cancel, edit, delete and the action
  on many, used in a real browser. Editing, deleting and acting on many change
  data, so the script refuses to do them outside your own machine.

It does not cover lists with thousands of items (nelcota-lists), extreme content
(nelcota-chaos) or form autofill and validation (nelcota-forms).

## References

- [references/patterns.md](references/patterns.md) — Tested code for select all, acting on many, shared names and undo
