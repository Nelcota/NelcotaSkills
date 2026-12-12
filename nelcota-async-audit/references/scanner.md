# Scan selected source files

The [scanner](../scripts/audit.mts) reads source and inferred types through the TypeScript compiler. It does not run the application, change files, or submit work to a service. It analyzes the named files only. TypeScript may read their project configuration, imports and declarations to resolve types.

## Run

Use Node 26 and TypeScript 7.0.2. The compiler API used here is version-sensitive. By default the script resolves TypeScript relative to its installation. For a standalone copy, set `TS_DIR` to a trusted directory containing `node_modules/typescript`. A separate tooling directory works even if the audited project uses a different compiler.

```sh
node scripts/audit.mts examples/order-summary.mts
node scripts/audit.mts --json --strict /path/to/route.ts /path/to/job.mjs
```

Pass explicit paths to JS, JSX, TS, TSX or their module variants. Relative paths start at the current working directory. Use `--` before paths beginning with a dash. Linked files use the target project's configuration. The report shows only the first path to each resolved file. A directory, declaration file, syntax error or TypeScript configuration parsing error stops the scan before any file reports are printed.

Both formats locate candidates and unresolved types by one-based line and column. JSON separates each file's `findings` and `unknownTypes`. The latter marks inspected expressions where a type was missing, `any` or `unknown`. Use the project's type check for full compiler diagnostics.

Exit code 0 means the scan ran. With `--strict`, any candidate including explicit `void` yields 1. Invalid input or a compiler failure yields 2. Unresolved types alone do not trigger 1. Inspect coverage before relying on a result in CI.

## Triage

| Rule | Decisive check |
| --- | --- |
| `async-executor` | Reject an awaited operation inside a Promise executor. Does the outer promise settle and does the failure reach its caller? Avoid an async executor when a direct async function can express the work. |
| `async-predicate`, `promise-condition` | Resolve the predicate to false. Check which branch ran or which elements survived. Synchronous array methods consume the promise object as a truthy value. Preserve short-circuiting when it matters. |
| `async-for-each` | Hold the first callback and reject another. Check when the enclosing function completes. The scanner checks arrays, tuples, maps and sets. A custom method can have a different contract. |
| `await-array`, `discarded-array` | Locate the owner of the individual promises. A map may already have started every task. Joining afterward cannot bound concurrency. |
| `await-in-join` | Inspect direct awaits inside an array passed to a Promise combinator. Earlier calls can be running without a handler while later calls wait to start. Check prerequisites before changing evaluation order. |
| `floating-promise`, `void-promise` | Inspect discarded calls, including chains ending in `.finally()`. Check for internal recovery or a runtime that owns completion. Intentional detachment still requires a viable lifetime. |

## Interpret ambiguous results

- `enabled && save()` discards the result when used as a statement. In `return enabled && save()`, the caller receives it. Trace that caller. In `if (pending)`, distinguish a promise object from an optional value whose presence matters.
- `task.then(undefined, log)` handles rejection if `log` succeeds. In `task.then(save, log)`, a rejection from `save` still needs an owner. The scanner checks callback return types and explicit throws in inline handlers, including handlers held in local constants. A synchronous helper can still throw indirectly.
- A callable `then` marks a possible promise. Check custom APIs. Dynamic method names, mutable aliases, work stored for later, and callbacks typed as returning `void` across module boundaries need manual review. Direct top-level registrations from `node:test` are suppressed because the runner owns the tests.

Use the [execution guide](patterns.md) for latency, scheduling and failure probes.
