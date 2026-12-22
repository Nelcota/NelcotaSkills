---
name: nelcota-types
description: >-
  Finds and fixes the places where a TypeScript project's types claim what
  nothing checks, with the project's own type checker: JSON, responses and
  storage reads typed without being checked, casts that claim more than the
  value is (as unknown as, as HTMLInputElement), generic helpers like
  fetchJson<T> where every call is a hidden cast, switches that miss a member
  of a union, @ts-ignore, and strict flags left off, with how many errors each
  would raise. Fixes at the source: checks input once at the boundary (zod,
  valibot or a type guard) and lets the checked type flow inward, then proves
  it with tsc and a before/after count. Use when the user asks to review,
  harden or clean up types, remove any or casts, turn on strict mode, type an
  API response, or says it crashed although "TypeScript said it was fine"
  (in Portuguese: tipagem, tipos, any, cast, strict, "o TS não acusou").
  Not for code style, formatting, or plain compile errors.
license: MIT
---

# Nelcota Types

A type is a claim about a value. Most claims are checked: the compiler sees the
value being made and refuses a wrong one. A few are not, and those are where
production crashes that "TypeScript allowed" come from: `await res.json() as
Order[]`, `JSON.parse(saved)`, `row as unknown as User`, `fetchJson<T>(url)`.
The compiler takes the code's word for each of them, and every line after it is
checked against a type nobody verified.

Nelcota Types asks the project's own type checker (the TypeScript its `tsc`
uses, 7 through its native API, 5 and 6 through the classic one) where those
claims are, groups them by the one place a fix removes many, and measures the
strict flags the project leaves off. You fix at the source, then audit again:
the count goes down and the project's type errors do not go up.

## What it checks

| Rule | The claim nothing checks | Level |
|---|---|---|
| `unchecked-any` | an `any` or `unknown` from a call (`res.json()`, `JSON.parse`, `require`) given a real type: by `as`, `satisfies`, a declared variable/field/parameter, an assignment, an object/array literal, a return type or an argument | issue |
| `double-cast` | `x as unknown as T`: a cast the compiler refused, forced through | issue |
| `narrowing-cast` | `x as T` where `x`'s type does not fit `T`: `event.target as HTMLInputElement`, `{} as Order` | issue |
| `generic-cast` | `fetchJson<T>(url)`: T is in no parameter, so each call picks a type and the body casts to it; one finding per function, with its calls | issue |
| `non-exhaustive` | a switch over a union that leaves a member out, with no default | issue |
| `ts-ignore` | `@ts-ignore` or `@ts-nocheck` | issue |
| `strict-off` | `strictNullChecks` or `noImplicitAny` off, so null and any go unreported everywhere | issue |
| `default-swallows` | members of a union that fall into `default` unnamed: a member added later will too (warn) | warn |
| `non-null` | `value!` where the value can be null or undefined | warn |
| `explicit-any` | `any` written in the code | warn |
| `any-inferred` | `const data = await res.json()`: a variable that is any, so nothing that reads it is checked | warn |
| `bare-expect-error` | `@ts-expect-error` with no reason | warn |

How each one is measured, what it leaves alone on purpose, and its known false
positives: [references/rules.md](references/rules.md).

## Requirements

- Node 22.18 or later (runs the `.ts` scripts directly). Not Bun: outside Windows, TypeScript 7's API needs Node.
- TypeScript 5.0 or later installed in the project. The audit uses that copy,
  found from the project folder up, so it sees the project exactly as `tsc`
  does. A project folder with no `node_modules` may still have one above it (a
  monorepo): run the audit to find out, and it says when there is none. Then
  ask the user before installing one; `--typescript <folder>` points at another
  copy.
- No dependencies to install.

## The loop

Copy this checklist into the work and tick it as you go.

```
- [ ] 1. Baseline: audit, save the report; flags if the strict flags are off
- [ ] 2. Read the findings by root, issues first
- [ ] 3. Fix at the source, boundary first
- [ ] 4. `strict-off` found: measure the flags again, turn it on at +0
- [ ] 5. Prove it: audit again, compare, run the project's tsc and tests
- [ ] 6. Deliver: "issue N → 0", what changed, what was left and why
```

### 1. Baseline

Run from the project folder (or pass the folder or a tsconfig):

```sh
node <skill>/scripts/types.ts audit --out .types/before --format text
```

A tsconfig with `references` and no files of its own (a monorepo) is replaced
by the projects it references. Test files (`*.test.ts`, `*.spec.ts`,
`__tests__/`) and generated code (`*.gen.ts`, a `@generated` header) are skipped
and counted; `--tests` audits tests too. When the user asked about part of the
project, pass `--scope src/api` (repeatable).

The first line says which TypeScript ran and how many type errors the project
has now. If it has errors, tell the user before changing anything: the audit
still runs, but the proof in step 5 needs that number not to go up.

When the report lists flags as off, measure them:

```sh
node <skill>/scripts/types.ts flags --format text
```

It checks the project again with each flag on (through a temporary tsconfig
beside the real one that extends it, always removed) and prints how many errors
each would raise, and in which files. What to do with the numbers:

- **`strictNullChecks` or `noImplicitAny` off** (the `strict-off` finding):
  measure again after step 3, since handling the missing cases usually removes
  its errors. At `+0`, turn it on in the audited tsconfig: it changes no code
  and closes the finding. Above 0, leave it off and give the user the numbers.
  Leave it off too when the user asked for only part of the project or said not
  to touch the config.
- **Any other flag**: do not turn it on unless the user asks; give the numbers.

Either way, tell the user which flag you turned on or left off. How to adopt
one that raises errors: [references/flags.md](references/flags.md).

### 2. Read by root

Each finding has its file and line, the code, and a `cause` that names the
claim and the value behind it. `roots` at the end groups the findings one fix
removes: five `unchecked-any` with root `res.json()` are one boundary, and a
`generic-cast` lists every call (`calls:`) its fix will touch.

Read issues first. A finding you believe is wrong: read the code and the types
it quotes first. If it truly is wrong, leave the code as it is and list the
finding under "not fixed, why"; never change code to quiet the audit.

### 3. Fix at the source

The order matters, because a fix at the source removes findings further in:

1. **Boundaries** (`unchecked-any`, `any-inferred`): check the value where it
   enters, once, and let that type flow inward. With a schema library the
   project already has, use it (`fixes` in the report names it); without one,
   a type guard that checks the fields the code reads. Do not add a library
   without asking. How, per library and per source of input (fetch, JSON,
   storage, env, messages, forms, caught errors):
   [references/boundaries.md](references/boundaries.md).
2. **Generic casts**: make the caller pass the check (`fetchJson(url,
   OrderList)`) and infer T from it; then edit each call the finding lists.
3. **Casts** (`double-cast`, `narrowing-cast`): narrow instead of claiming
   (`instanceof`, `in`, a discriminant, a guard), or fix the type where the
   value is made so no cast is needed.
4. **Switches**: name every member; end with a `never` check so a new member
   fails the build.
5. **`!`, `any`, comments**: handle the missing case, write the real type or
   `unknown`, fix what `@ts-ignore` hid.

Rules that keep a fix honest:

- A cast is not fixed by another cast, a `!`, a wider type, `?.` or a `try`
  that hides the failure. Each of those moves the claim; it does not check it.
- A check must reject what is wrong, and say so: throw an error with the
  input's name, or return a value the caller has to handle (`null`, a
  `Result`). Never fall back silently to a made-up value the code then trusts.
- Change a type that many files share, and every one of them changes: say so
  to the user first, with the count.
- The repository's own rules (its CLAUDE.md or AGENTS.md, lint config) win over this list.

### 4. Close strict-off

Only when the baseline had a `strict-off` finding: run `flags` again and follow
the rule in step 1. Remove a `false` that cancels `strict: true` in the audited
tsconfig; when the `false` comes from a config it extends, write `true` in the
audited one, so no other project changes.

### 5. Prove it

```sh
node <skill>/scripts/types.ts audit --out .types/after --format text
node <skill>/scripts/types.ts compare .types/before .types/after
```

`compare` prints `issue 9 → 0 · warn 4 → 1 · type errors 0 → 0` and lists any
finding the fix created; it exits 1 on a new finding or on more type errors.
Then run the project's own type check and tests (its `tsc --noEmit`, `npm test`
or what the repository uses): the audit reads the types, the tests run the code.

For each boundary you fixed, show that the check now rejects bad input: a test
that feeds it a wrong shape and expects the error, or, with no test runner, a
`// @ts-expect-error` line that passes a wrong value to the new typed function.
A check that has never failed proves nothing.

Stop when no issue is left. Fix a warning when the fix is local; otherwise list
it. If the same finding survives two attempts, stop and show it to the user.

### 6. Deliver

A short message in the user's language: the line from `compare`, one sentence
per root on what changed and where, the result of the project's tsc and tests,
and each finding left on purpose, with why. Name any type you changed that other
files use. Then delete `.types/` or add it to `.gitignore`.

## What it cannot see

- `.vue`, `.svelte` and `.astro` files, and JavaScript, are not audited.
- A check that is wrong (a guard that tests the wrong field) passes as checked:
  the audit sees that a check exists, not that it is right. Review each guard
  you write against the type it claims.
- `any` that comes from a library's own types past the first call that returns
  it is reported once, at that call, not at every use.
- Comments are scanned lexically (strings, template literals and regex literals
  are skipped), while JSX text in `.tsx` that looks like `// @ts-ignore` is
  still not parsed as JSX.

## In CI

`--fail-on issue` exits 1 when any issue is found (`warn` counts warnings too).
Exit 2 is a usage or setup error (no tsconfig, no TypeScript) and 3 a failure
of TypeScript itself, so a broken run never passes as clean. Default output is
compact JSON; `--format text` reads better for a person or an agent. Report
fields: [references/output.md](references/output.md).

## Files

- `scripts/types.ts`: the CLI. Run it; do not read it to use it.
- `scripts/engine/`: loads the project's TypeScript, native (7) or classic (5
  and 6), behind one interface.
- `scripts/rules/`: one file per family of rules, and `catalog.ts` with each
  rule's level and fix.
- `scripts/cli/`: flags, the audit run, `flags`, the report and `compare`.
- `examples/orders/`: a small project with every rule planted;
  `examples/orders-fixed/` is the same project fixed with type guards, and
  audits clean.
