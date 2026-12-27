# nelcota-types

A type audit for TypeScript projects that asks the project's own type checker
where its types claim what nothing checks: responses and parsed JSON given a
type without being checked, casts that claim more than the value is, generic
helpers like `fetchJson<T>` where every call is a hidden cast, switches that
miss a member of a union, `@ts-ignore`, and strict flags left off, with how many
errors each would raise. It uses the TypeScript the project has: 7 through its
native API, 5 and 6 through the classic one.

It is an [Agent Skill](https://agentskills.io): an agent reads `SKILL.md`,
runs the audit, fixes each finding at its source (one check at the boundary,
with the project's schema library or a type guard, instead of a cast at every
use) and audits again. The CLI also works on its own, in a terminal or in CI.

```
issue 6 → 0 · warn 5 → 0 · type errors 0 → 0
```

## Install as a skill

```sh
npx skills add Nelcota/NelcotaSkills --skill nelcota-types
```

Then ask in plain words: "review the types in this project", "get rid of the
any and the casts", "type the API responses properly", "it crashed but
TypeScript said it was fine", "how much would turning on strict cost?".

## Requirements

- Node 22.18 or later. The scripts are TypeScript run directly;
  nothing to install or build.
- TypeScript 5.0 or later installed in the project, found from the project
  folder up, like its `tsc`. `--typescript <folder>` points at another copy.

## CLI

```sh
node scripts/types.ts audit [project folder|tsconfig] [options]
node scripts/types.ts flags [project folder|tsconfig] [options]
node scripts/types.ts compare <before-dir> <after-dir>
```

| Option | |
|---|---|
| `--tsconfig <path>` | The tsconfig to load (default `tsconfig.json` in the project folder) |
| `--typescript <folder>` | The typescript package to use (default: the project's own) |
| `--scope <path>` | Only report files under this path, repeatable |
| `--tests` | Also audit test files, skipped by default |
| `--out <dir>` | Where `report.json` and `flags.json` go (default `.types`) |
| `--fail-on <none\|issue\|warn>` | Exit 1 when findings reach this level |
| `--format json\|text` | Output on stdout (default `json`; `--json` is a shortcut) |

`flags` checks the project again with each recommended strict flag it leaves
off, through a temporary tsconfig beside the real one that extends it (always
removed), and counts the new errors per flag and file.

## Example

`examples/orders/` is a small order screen with the lies typed code ships most:
a `fetchJson<T>` the callers trust, `JSON.parse` returned as an `Order`,
`event.target as HTMLInputElement`, `row as unknown as Order`, a switch that
forgets `cancelled` and one whose `default` hides three statuses,
`items[0]!`, `@ts-ignore` over a typo, and a parameter typed `any`. It
compiles with no error. `examples/orders-fixed/` is the same project with one
type guard per boundary, and audits clean.

```
$ node scripts/types.ts audit examples/orders --format text
TypeScript 7.0.2 (native) · 3 file(s) · 0 type error(s) · 6 issue · 5 warn
  F1 issue double-cast examples/orders/src/view.ts:27:58
     export const toOrder = (row: Record<string, unknown>) => row as unknown as Order
     row passes through `unknown` to become `Order`: neither step is checked
  F2 issue generic-cast examples/orders/src/api.ts:4:14
     export const fetchJson = async <T>(url: string): Promise<T> => {
     fetchJson<T> returns a T it never receives: each call that picks T with <…> is an unchecked cast (2 calls do)
     calls: examples/orders/src/api.ts:10, examples/orders/src/api.ts:12
  F3 issue narrowing-cast examples/orders/src/view.ts:25:55
     export const readQuantity = (event: Event) => Number((event.target as HTMLInputElement).value)
     event.target is `EventTarget | null`; `as HTMLInputElement` claims more than that, and nothing checks it
  F4 issue non-exhaustive examples/orders/src/view.ts:4:3
  F5 issue ts-ignore examples/orders/src/view.ts:32:3
  F6 issue unchecked-any examples/orders/src/api.ts:17:10
  F7 warn any-inferred examples/orders/src/api.ts:22:9
  F8 warn default-swallows examples/orders/src/view.ts:17:3
  F9 warn explicit-any examples/orders/src/view.ts:36:30
  F10 warn non-null examples/orders/src/api.ts:17:21
  F11 warn non-null examples/orders/src/view.ts:29:43
```

(Shortened: each finding also lists its code and cause, and the report ends
with the fix for each rule.)

## CI

Exit codes: 0 passed, 1 findings over the limit, 2 usage or setup error, 3
TypeScript failed. A run that could not load the project never passes.

The path below is where Claude Code installs the skill (`.claude/skills/`);
Codex and most other agents install it in `.agents/skills/`.

```yaml
- run: node .claude/skills/nelcota-types/scripts/types.ts audit --fail-on issue --format text
```

## Tests

From the repository root (tests live outside the installed skill folder), on
TypeScript 7 and on TypeScript 6 (`@typescript/typescript6`):

```sh
bun test tools/skill-tests/nelcota-types
```
