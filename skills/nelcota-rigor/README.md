# nelcota-rigor

Makes a coding agent follow a change to where it ends. Fixing the line the user
pointed at is the easy part; what gets missed is the `0.1` that meant "10
installments", the key built in pieces that no search finds, the other screen with
the same mistake, the button that never appeared.

It is an [Agent Skill](https://agentskills.io): short instructions around one
script, which reads your `git diff` and lists the places that still look like what
you changed.

## Install as a skill

```sh
npx skills add Nelcota/NelcotaSkills --skill nelcota-rigor
```

Once installed, the agent loads it on its own when it fixes a bug or changes how
something works. To call it on purpose, ask in plain words ("fix this and check
where else it happens") or type `/nelcota-rigor` in Claude Code or
`$nelcota-rigor` in Codex.

## The script on its own

It needs Node 22.18 or later and a git repository, has no dependencies and
changes nothing:

```sh
node scripts/reach.ts                  # what the uncommitted changes did not reach
node scripts/reach.ts --base main      # the same for a whole branch
node scripts/reach.ts ../shop --json   # another folder, every place, as JSON
```

After changing the limit of installments from 10 to 12, it prints, among others:

```
10 was replaced in src/card/limit.ts:1. It may still be here, written the same or another way:
  src/products/caption.ts:4  (10% as a factor)  …or from ${format(Math.ceil(price * 0.1))} a month on the card
  data/store.json:4  (the same number in words)  "banner": "On the card, up to ten installments."
  src/card/fees.ts:3  (a list of 10 items: one for each?)  const FEES = [2.9, 3.4, 3.4, 3.4, 3.4, 3.4, 3.9, 3.9, 3.9, 3.9]
```

It works by likeness, on text: it reads any language, knows number words in
Portuguese and English, and lists candidates, not mistakes. It does not see a value
computed at run time, a service outside the repository, or data in a database.

## References

- [references/examples.md](references/examples.md) — Wrong and right versions of each situation
