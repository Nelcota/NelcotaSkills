---
name: nelcota-rigor
description: >-
  Use when fixing a bug or changing how something already works: a wrong total,
  an error, a failing test, a new rate or rule, a renamed field, an added
  option, data to delete or merge (não bate, deu erro, arruma, conserta, muda,
  troca, renomeia, libera, tira). Follows the change to every place it reaches,
  proves it with a check that was run, and says what is left.
license: MIT
---

# Nelcota Rigor

The line the user pointed at is usually the easy part. What they find later is
the rest: the other screen with the same mistake, the saved record that still
holds the old value, the button that never appeared. This skill makes you follow
the change to where it ends, prove it, and say what you left.

Scale it: for a typo or a value used in one place, run the searches below, make
the edit and report in one line. For data, auth, money, migrations, deletes and
deploys, do every step, and stop before what cannot be undone.

## 1. Read first

- The repository's instructions (`CLAUDE.md`, `AGENTS.md`) and the documents
  about the area you will change (`docs/`, a README beside the code). They hold
  the rules the code does not explain, and they outrank this skill.
- The code you will change, its callers and its tests.
- The helper that may already exist, and the installed version of any API you
  call.

## 2. Follow the change to where it ends

Do this **before editing**, with real searches over the whole repository: source,
data, config, docs, scripts, tests. Start from what the change is, not from the
file you happen to have open. Write down the forms it can take, then search for
each one. For a fee of 2%: `2`, `0.02`, `1.02`, `2%`. For `createdAt`: `created`,
`Created`, `created_at`, ``}At` ``. A search for the word alone finds the places
that are named well, and those are rarely the ones that break.

| The change | What to search for |
|---|---|
| **A mistake to fix** | The same mistake written by someone else. Search for the *operation* (the call, the comparison, the conversion), not for the function's name: a copy has another name and another shape. |
| **A name** | The exact name, then its pieces, in other cases. A key can be built at run time (`${step}At`), matched by a pattern, or stored in JSON and config. |
| **A value or a rule** | The same number written in another way or another unit, and in words: messages to the customer, documents, copies that never used the constant. |
| **A new option or permission** | Every place that lists its siblings. Walk the path of the person who will use it, from the menu or button to the result and the report. It is done when that person can do it, not when the function accepts it. |
| **Something to delete or merge** | Everything that points to it by id: records, lists, totals. Move or fix the pointers, and check that what is left still opens. |
| **A shared function** | Its callers, and the limit or rule each one depends on. When only one caller has the problem, change that caller. |
| **A bug that wrote data** | The records already saved wrong. Count them and name them; the fixed code does not repair them. |

**Do what was asked.** A place that needs a decision holds up that place, not the
request: make the change, keep everything around it working, and ask about the
rest. Stop without changing anything only when the request itself cannot be
undone or goes against a written rule.

For each place found:

- **Same change, same reason:** make it now. It is part of the request, not extra
  scope.
- **Needs a decision that is the user's** (another rule, saved data, a screen that
  shows something new): leave it, and name it in the report with the file and
  what happens until they decide.
- **A name or format someone outside depends on** (a partner's API, a file others
  read, a migration that already ran): keep it, and say so.

Never leave a place you found out of both the diff and the report.

## 3. Ask, assume or push back

- **Ask** when the readings lead to different work and a wrong guess is hard to
  undo. **Assume, and say so,** when it is cheap to undo.
- **Push back** when the literal request breaks something else or goes against a
  written rule. Quote the rule and its file, say what would break, and offer the
  change that gets them what they want. The user's diagnosis is a clue, not the
  specification; their example with numbers is.
- **The cause may not be in the code** (an expired key, a service that is down, a
  wrong record). Then say that and what they have to do, and leave the code
  alone.

With nobody to answer, take the safest reversible option and list it as an open
question.

## 4. Change only what that takes

- No tidying, renaming or reformatting of what the change does not reach; mention
  it at the end.
- Follow the style of the file. No new dependency, commit or push unless asked.
- Fix the cause. An optional chain, a `try` or a `sleep` that makes the error
  vanish hides it.

## 5. Prove it

- **See it fail, change the code, see it pass**, with the user's own example.
  Green tests before the fix only mean that they miss the bug.
- Add a test for the bug.
- **Run every place from step 2 once after the change**, the ones you left alone
  too: call the function, open the screen, load the file. Reading it is not
  enough. If it now throws, shows an empty space or a wrong value, your change
  did that: fix it, and only then ask about what is left.
- Search for the old forms again. Each one that is still there has a reason you
  can say.
- Run the repository's own checks at the end.
- **A fake pass is worse than a failure**: loosening or skipping a test, copying
  the new output into an expected value, mocking the thing under test, turning
  off a rule. If that looks like the only way, stop and say why.
- After two fixes that did not work, undo them and reread the path from the
  start.

Which check fits which task: [references/verification.md](references/verification.md).

## 6. Report

Open with the result, in the user's language and in plain sentences. Then,
leaving out what is empty:

```
Changed: <what and where>
Also reached: <the other places from step 2: fixed, or left and why>
Verified: <what you ran and what came out>
Not verified: <what, and why>
For you to decide: <saved data, limits, wording, with your recommendation>
```

Use "done", "fixed" and "tested" only for what you ran. When another skill or the
repository sets the shape of the final message, keep that shape and add what it
lacks.

Before sending, read the diff once and ask: **if the user opens every screen, file
and report this touches, will any of them surprise them?** If so, go back to
step 2.

## Reviewing someone else's change

Ask of someone else's diff what you would ask of yours:

- **Reach:** which place from step 2 did it miss?
- **Scope:** does every changed line serve the stated goal?
- **Proof:** was the bug reproduced, can the new tests fail, is any of them
  a fake pass?
- **Cause:** does the fix remove the cause or hide the symptom?

Give each finding its file and line, what goes wrong and when, and how sure you
are. Leave preferences out unless asked: they bury the bug that matters.

A wrong and a right version of each situation:
[references/examples.md](references/examples.md).
