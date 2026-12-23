---
name: nelcota-rigor
description: >-
  Use when the user asks for a fix or a change in an existing project, as the
  first step, before opening files, even if it looks like one line (arruma,
  corrige, muda, coloca, faz ele, não deixa, libera, tira, agora é). The place
  they name is rarely the only one: lists every other file, message, report and
  saved copy the change has to reach, and proves that it works.
license: MIT
---

# Nelcota Rigor

The line the user pointed at is the easy part. What they find later is the rest:
the `0.1` that meant "10 installments", the key built as `${step}At`, the other
screen with the same mistake, the button that never appeared. A search for the
name you know does not find those. This skill has a script that reads your diff
and lists them.

```
- [ ] 1. Read the project's rules and the documents of the area
- [ ] 2. Make the change the user asked for
- [ ] 3. Run reach, settle every place, run it again
- [ ] 4. Prove it by running it
- [ ] 5. Say what changed, what else it reached and what is left
```

Needs Node 22.18 or later and a git repository. `<skill>` is the folder of this
file.

## 1. Read the rules

`CLAUDE.md` or `AGENTS.md`, and whatever `docs/` or README talks about the area.
They outrank this skill. When the request goes against something written, see who
can change it:

- **The person asking can.** A limit, an hour, a price, who may do what: the
  request is the new rule. Make the whole change, move what stands in its way by
  the least that works, change the document with the code, and begin the report
  with the rule that changed. Do not stop to ask whether they meant it.
- **The person asking cannot.** A law, a contract with someone else, security or
  personal data, something already charged or issued, records that cannot come
  back. Do not write that part. Quote the rule and its file, and offer, or make,
  what the rule allows.

When the cause is not in the code (an expired key, a service that is down), name it
and change nothing.

## 2. Make the change

See a bug fail with the user's own example before you fix it. Change the cause,
in the style of the file, and nothing that the change does not reach.

## 3. Follow it to where it ends

With the change in the working tree, not committed yet, and also when you are sure
that you found everything: that is when a place is missed.

```sh
node <skill>/scripts/reach.ts
```

It prints places outside your diff, the likeliest first:

| What changed | What it looks for |
|---|---|
| A number | the same number, in words, as a factor (`0.1`, `1.02`), as a list with that many items |
| A name or a text | the same, in another case, built from pieces, shortened (`DEC`), the same digits |
| An option added to a list | the other lists of its siblings that do not have it |
| A line corrected | lines that do the same operation under another name |
| A field read in another way | others that compare, cut or convert that field |
| A function | who uses it, who keeps its result in memory, who reads the field it fills, who builds the same record |
| Code that reads or writes a file, a table or a key | the other code that does |

Open every place and settle it:

- **The same change:** make it now. It is part of the request.
- **Right as it is:** another rule that happens to share the number, a format a
  partner requires, a migration that already ran, history. Leave it.
- **It breaks because of your change:** a caller with a limit of its own, a screen
  that now finds nothing. Fix it so that it works with the change.

Then **run it again**. Each fix is a new diff and can reach further. Stop when you
can say why each place still listed is right.

The script cannot see these. Think of them yourself:

- **The person's path.** A new permission or option is done when that person can
  use it: the menu, the button, the check on the server, the report.
- **What was worked out from the old situation.** A copy kept in memory, a file
  generated from it, a total or a count written by hand (20 slots a day, because
  it used to open for 10 hours), a sentence shown to customers.
- **Records already saved.** Fixed code does not repair what the bug wrote. Count
  and name them, and do not rewrite them unasked.
- **What points to something you delete or merge.** Move or close it first. New
  work must stop going there, access must end, history must still open.

**Finish the request.** A doubt about one place holds up that place, never the
request. When one choice loses nothing and can be undone, make it and say so:
mark as inactive instead of erasing, share the new work among those who stay,
keep the lower limit. Ask only when a wrong guess would lose data or money.

## 4. Prove it

- Run the user's example again, and once each place you touched or that uses what
  you touched. Reading it is not running it.
- Leave a test that fails without the fix, then run the project's own checks.
- Never make a test pass by loosening it, skipping it or pasting the new output
  as the expected one. If the old expectation held the bug, say so.

## 5. Report

In the user's language, the result first, in plain sentences. Leave out what is
empty:

```
Changed: <what, and where>
Also reached: <the other places: fixed, or left and why>
Checked: <what you ran and what came out>
Not checked: <what, and why>
For you to decide: <records already saved, limits, wording, with your suggestion>
```

## Reviewing someone else's change

Compare with where the branch began, and ask which of these places it missed:

```sh
node <skill>/scripts/reach.ts --base <commit>
```

Then: does every line serve the goal, was the bug reproduced, can the new test
fail, does the fix remove the cause? Give file, line and what goes wrong. Leave
preferences out.

Wrong and right versions of each situation:
[references/examples.md](references/examples.md).
