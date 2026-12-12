# Run the type-aware scanner

The [scanner](../scripts/audit.mts) is a read-only aid for all three modes. It reads selected files and their TypeScript project, imports and declarations. It does not run the target application or write fixes. Perform Fix and Simplify in the target project with its own tests after checking the contract.

## Setup and commands

Use Node 26 and TypeScript 7.0.2. This scanner consumes version-sensitive compiler APIs. It resolves TypeScript from the skill by default. For a standalone installation, set `TS_DIR` to a trusted tools directory with `node_modules/typescript` installed. To prepare a separate tools directory, run `npm install --prefix /path/to/tools --no-save typescript@7.0.2` there when needed. Set `$env:TS_DIR = '/path/to/tools'` in PowerShell or `export TS_DIR=/path/to/tools` in a POSIX shell. The application can keep its own compiler.

Run from the installed skill folder or use the absolute script path from a project. Select explicit source files, including JS, JSX, TS, TSX and module variants. Relative inputs start at the current working directory. Use `--` for names beginning with a dash. Expand directory selections and globs before invoking the scanner.

```sh
node scripts/audit.mts examples/behavior-matrix.mts
node scripts/audit.mts --json --strict /path/to/patch.ts /path/to/Badge.tsx
```

The example intentionally includes competing fallbacks. Use [the matrix](../examples/behavior-matrix.mts) to examine which values they treat differently.

## Read the report

Each JSON file entry has `file`, `options`, `findings` and `unknownTypes`. Locations use one-based lines and columns. Inspect the effective flags in [the TypeScript guide](typescript.md). A null config indicates compiler inference. Disabled strict null checking can hide missing values. Compare with the owning build before simplifying.

| Rule | Evidence to seek |
| --- | --- |
| `unsafe-access`, `unchecked-index` | Compiler diagnostic or nullable receiver, empty array, sparse slot, missing lookup or invalid call. Inspect optional chain boundaries. |
| `falsy-guard`, `falsy-filter`, `falsy-fallback`, `null-fallback` | Try a reachable zero, false, blank, NaN or explicit clear. Check whether `.filter(Boolean)` should drop those entries. A fallback may be intentional. |
| `jsx-number` | Render the zero case and inspect the child text. |
| `non-null-assertion`, `nullable-cast`, `unknown-cast` | Find the runtime validation or lifetime guarantee for each assertion. |
| `redundant-guard`, `redundant-fallback`, `redundant-optional`, `redundant-assertion` | Check the narrowed identifier against real inputs before removing a branch. |
| `number-coercion`, `boolean-coercion`, `global-coercion` | Check accepted types, blank literals and conversion order. |

`evidence` distinguishes TypeScript diagnostic codes from heuristic clues. `unknownTypes` marks inspected expressions with missing, any, unknown or unresolved generic types. It is partial coverage. The scanner does not prove business semantics, follow every alias, evaluate schemas or validate the entire build. Check dynamic string conversions, custom validators, computed keys and effects manually. Unchecked JS may lack diagnostics for optional-chain continuations. The scanner skips broad strings in `Number(text)` because prior grammar validation is invisible in the type.

Exit code 0 means the scan completed. `--strict` returns 1 for any candidate, including intentional behavior. Unknown types and disabled options alone do not trigger 1. Invalid arguments, unreadable sources, syntax errors or compiler failures return 2. Use the project's normal type checker for full diagnostics.
