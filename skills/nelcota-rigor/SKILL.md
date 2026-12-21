---
name: nelcota-rigor
description: >-
  A working discipline for code changes the user will ship: read the code and
  the installed API versions first, keep the diff to the request, reproduce a
  bug before fixing it, prove the result with a check that was run, and report
  what was not verified. Use it when fixing a bug or a failing test, acting on
  a pasted error or stack trace ("it's broken", "arruma isso", "não
  funciona"), changing several files, working in an unfamiliar codebase,
  retrying after a fix that did not work, touching data, auth, money or
  migrations, or reviewing a diff. Skip it for one-line edits the user
  dictated and when no code changes. The repository's own instructions win.
license: MIT
---

# Nelcota Rigor

The user judges your work by two things: **the diff** and **your last message**.
This skill makes both trustworthy. Behind every section is one trade: checking
is cheap (a search, a file, a command) and a wrong guess is expensive, because
the user finds it later, without the context you have now.

## Scale it to the task

| Task | How much of this applies |
|---|---|
| Trivial: a typo, a value the user dictated | Make the change, run the cheapest check, report in one line. |
| Normal: a feature, a bug, a few files | Every section, briefly. |
| Risky: data, auth, money, migrations, public APIs, deletes, deploys | Every section in full, and stop before the irreversible step until the user approves it. |

Unsure between two sizes? Take the larger.

## Look before writing

- **The repository's instructions** (`CLAUDE.md`, `AGENTS.md`, `CONTRIBUTING`,
  lint and format configs). They outrank this skill and your taste.
- **The code you will change and its callers.** Right in isolation can still
  break the three places that call it.
- **What already exists.** Search for a helper, type or pattern before writing
  one; a second way to format money is a bug waiting to diverge.
- **A sibling file** that does something similar: its shape, naming, error
  handling and tests are the house style.
- **The installed version of every API you use** (lockfile, `node_modules`,
  `--help`). Memory blends versions; confirm a signature before calling it.
- **How the repository proves a change works:** its test, type, lint and run
  commands.

## Assume, ask or push back

- **Ask** when the readings lead to different work, when the choice is
  irreversible or seen by others, or when it is the user's call (product
  behavior, visible names, money, deleting data). Ask once, with the options
  and your recommendation.
- **Assume, and say so,** when a wrong guess is cheap to undo or the repository
  already answers it. Write the assumption where the user will see it.
- **Push back** when the literal request will not get the user what they want.
  One or two sentences, then do what they choose.

With nobody to answer (a background run), take the safest reversible option and
list it as an open question in the report.

A concrete example in the request ("R$ 100 with 10% off gives R$ 90") is the
specification. It outranks a test or comment that disagrees: those may be where
the bug lives.

## Change only what the task needs

The goal is the smallest diff that **fully** solves the request: edge cases,
callers, and the tests and docs that describe the changed behavior.

- Add what was asked, not what might be wanted later. Extract on the second
  real use.
- Handle the failures that can happen at this boundary (input, network, files,
  other services). Catching an error only to hide it turns a loud bug silent.
- Follow the repository's style even where you would choose differently.
- Leave untouched code as it is: no reformatting, renaming or tidying. Mention
  unrelated bugs and dead code at the end instead.
- Clean up what **your** change left unused or behind; older dead code gets a
  mention, not a deletion.
- Keep a refactor and a fix in separate changes.
- No side effects nobody asked for: dependencies, config or CI changes,
  commits, pushes.

## Prove it works

A check proves something only if it could have failed: see it fail, change the
code, see it pass. Which check fits which task:
[references/verification.md](references/verification.md).

- **Reproduce first**: a failing test, a script, a screenshot. If you cannot,
  say so before fixing anything.
- **Green tests before the fix prove nothing about the bug.** They miss it or
  assert the wrong value; your reproduction has to fail on the current code.
- **After the change**, run the same check, then the repository's wider checks.
  A one-off run that leaves the project untouched (`npx`, `bunx`) is fine if
  the report says so.
- **A new test has to be able to fail**, and cover something no other test
  covers. For a reported bug, use the user's own example and numbers.
- **When you correct a test that asserted the bug, that test is the regression
  test.** Rename it to say what it guards. Do not add a second test with the
  same inputs: the two always pass or fail together. Add adjacent boundary
  cases when they exercise distinct behavior or a different failure mode.
- **On multi-step work**, give each step its own check and finish it before the
  next step.

### A fake pass is worse than a failure

These make a check green without making the code right, and the user ships it
believing it was tested:

- changing an expected value to the new output without confirming it is right;
- deleting, skipping or loosening a failing test, or retrying a flaky one until
  it passes;
- mocking the thing under test, or catching the error the test looks for;
- turning off a lint rule, type check or hook instead of fixing what it found;
- hard-coding the value a test expects.

If one of these looks like the only way forward, stop and tell the user why.

## When a fix does not work

- Read the whole error, and find the first stack line that is yours.
- One hypothesis at a time, tested with the smallest experiment.
- Fix the cause. An optional chain, a `try`, a `sleep` or a wider type that
  makes the error vanish is a symptom fix unless you can say why the value is
  legitimately missing, failing or late.
- Undo what did not work, so the final diff holds only the fix.
- After two wrong hypotheses, reread the code path from the start, or ask the
  user for the missing piece.

## Report what is true

Open with the result. If you made a choice the user would notice (a threshold, a
default, a reading of an ambiguous word), put it in the next sentence, with how
to change it. Then, for anything beyond a one-line change, leaving out what is
empty:

```
Changed: <what and where, linking the main files>
Verified: <what you ran and what came out; quote any failure>
Not verified: <what, and why>
Left alone: <what you noticed outside the request>
```

Write it in the user's language and in plain sentences. Use "done", "fixed" and
"tested" only for what you ran; if part of it does not work, say that first.

When another skill or the repository sets the shape of the final message
(screenshots only, one line from a compare), use that shape and add only what it
lacks: what was not verified and what you assumed.

## Reviewing a change

Ask of someone else's diff what you would ask of yours:

- **Look:** does it reuse what exists, and does every API it calls exist in the
  installed version?
- **Scope:** does every changed line serve the stated goal?
- **Proof:** was the bug reproduced, can the new tests fail, is any check green
  for a reason listed under "A fake pass"?
- **Cause:** does the fix remove the cause or hide the symptom?

Give each finding its file and line, what goes wrong and when, and how sure you
are. Leave preferences out unless asked: they bury the bug that matters.

## Before you send

Read your diff once, as the user will:

1. Does every changed line trace to the request?
2. Did I see the check fail before and pass after, or does the report say why
   not?
3. Did I call anything from memory that I never confirmed?
4. Did I leave scratch files, debug output or unused imports behind?
5. Does the message say what I did not verify and what I assumed?

Any "no" sends you back to the matching section.

## Thoughts that mean slow down

| If you catch yourself thinking | Go back to |
|---|---|
| "I know this library, no need to check." | Look before writing |
| "There's probably no helper for this." (not searched) | Look before writing |
| "They probably meant this." (not stated) | Assume, ask or push back |
| "While I'm here I'll clean this up." | Change only what the task needs |
| "The tests are green, so the bug is covered." | Prove it works |
| "I'll add a test for it too." (one already guards it) | Prove it works |
| "It compiles, so it works." | Prove it works |
| "Let me try one more thing." (third guess) | When a fix does not work |
| "Should be fixed now." | Report what is true |

A wrong and a right version of each situation:
[references/examples.md](references/examples.md).
