# nelcota-lists

A check for coding agents: does the list still work with thousands of items? In
our tests, agents often noticed that a table drew 8,000 rows, wrote it down as a
next step and delivered it that way. This skill makes them fix it when building
the screen and when reviewing it, without breaking search, totals or "select
all".

It is an [Agent Skill](https://agentskills.io): plain instructions, no scripts
and nothing to install.

## Install as a skill

```sh
npx skills add Nelcota/NelcotaSkills --skill nelcota-lists
```

Once installed, the agent loads it on its own when it builds or reviews a screen
with a list, table, catalog, feed or select fed by data. To call it on purpose,
ask in plain words ("does this table hold 10,000 rows?") or type
`/nelcota-lists` in Claude Code or `$nelcota-lists` in Codex.

## What it covers

- **How many items**: find the real number before deciding, and leave short
  lists alone.
- **What to draw**: a slice of the list, while search, count, sum, sort, "select
  all" and export still cover everything.
- **What to stop repeating**: lookups inside loops, formatting on every key,
  listeners that pile up, one request per item, refreshes that redraw for
  nothing.
- **How to check it**: typing and clearing the search on a phone-sized page with
  a slowed-down CPU.

It does not cover slow servers or database queries, bundle size, or lists that
are short by nature.

## References

- [references/patterns.md](references/patterns.md) — Tested code for pages, "show more", React and background refresh, paging on the server, and how to measure
