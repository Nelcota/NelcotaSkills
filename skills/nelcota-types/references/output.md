# Output

`audit` prints the report and writes it to `<out>/report.json` (default
`.types/report.json`); `flags` writes `<out>/flags.json`. JSON on stdout by
default, `--format text` for reading.

## report.json

| Field | |
|---|---|
| `tool` | `nelcota-types` |
| `typescript` | `{ version, api }`: the project's TypeScript, `native` (7) or `classic` (5, 6) |
| `tsconfig` | the tsconfig given; a solution tsconfig is read through its references |
| `files` | files audited |
| `skipped` | `{ tests, generated }`: files in scope that were not audited |
| `errors` | type errors the project has now, as its tsc counts them |
| `missingFlags` | recommended strict flags left off; `flags` measures them |
| `sum` | `{ issue, warn }` |
| `findings` | sorted by level, rule, file, line |
| `fixes` | how to fix each rule that has findings, with the project's schema library when it has one |

Each finding:

| Field | |
|---|---|
| `id` | `F1`, `F2`… in this report only |
| `rule`, `level` | see [rules.md](rules.md) |
| `file`, `line`, `column` | relative to where the command ran, 1-based |
| `code` | the line, trimmed |
| `cause` | the claim and the type behind it, measured |
| `root` | what several findings share (`res.json()`, `fetchJson`): one fix there removes them all |
| `sites` | for `generic-cast`: every call that picks the type, as `file:line` |

## compare

`compare <before-dir> <after-dir>` reads both `report.json` files:

```
issue 9 → 0 · warn 4 → 1 · type errors 0 → 0
  new issue narrowing-cast: src/view.ts:31 const input = event.target as HTMLInputElement
```

A fix edits lines, so findings are counted per rule and file, and matched by
occurrence count per rule, file and code: a finding that only moved lines is
not new, while duplicating an existing finding in the same file is caught as
new. A new one is listed with its code. `compare` exits 1 when a finding is new
or the type errors went up, and exits 2 if either `report.json` is missing or
malformed.

## Exit codes

| Code | |
|---|---|
| 0 | ran; nothing over `--fail-on` (default `none`) |
| 1 | findings at or over `--fail-on`, or `compare` found a regression |
| 2 | usage or setup: a bad flag, no tsconfig, no TypeScript |
| 3 | TypeScript failed on the project |
