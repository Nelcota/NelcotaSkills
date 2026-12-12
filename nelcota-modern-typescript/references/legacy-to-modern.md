# Modernization checks

Start with a concrete failure, maintenance cost or requested migration. Preserve public signatures, wire values, exceptions and side effects. Prefer the smallest change supported by the current build and [runtime](compatibility.md). A working test runner, bundler or library can stay in place.

## Language and types

| Candidate change | What to verify first |
|---|---|
| Replace an enum with an `as const` object and a derived value union | Check serialized values, numeric reverse lookup, declaration merging and existing imports. A type union alone provides no runtime object. |
| Convert a namespace to modules | Check runtime initialization, global consumers and merged declarations. Type-only ambient declarations serve a different purpose. |
| Replace a parameter property for native stripping | Declare the field and assign it in the constructor. Check base class initialization, decorators and property visibility. |
| Replace `any` or `as User` with `unknown` | Narrow with evidence. Parse external input and use the parsed output. An assertion, generic argument or `satisfies` check cannot validate a payload. |
| Replace a broad annotation with `satisfies` | Check the resulting inferred values and the emitted API. Use `as const` only where literal and readonly behavior is intended. |
| Replace a non-null assertion with a guard | Decide whether absence means failure, default, skip or retry. Preserve valid falsy values. |
| Replace boolean flags with a state union | Include legitimate combinations such as refreshing with prior data. Test values passed through variables and exhaustive switches. |
| Replace a handwritten predicate with inference | Check both outcomes and the compiler version. A truthiness filter can lose zero and empty strings. |
| Wrap a failure with `new Error(message, { cause })` | Preserve error identity when callers rely on `instanceof`, error codes or abort reasons. Avoid exposing the cause in a public response. |

See [type modeling](type-system.md) for worked examples.

## Modules, builds and tools

| Candidate change | What to verify first |
|---|---|
| CommonJS to ESM | Check package scope, default and named imports, dynamic loading, circular initialization, top-level await, file paths and consumers. `"type": "module"` also affects sibling scripts and configuration files. |
| Replace `__dirname` with `import.meta.dirname` | Check Node support, file URLs and whether the old path was relative to the process working directory or to the module. |
| Load JSON via `with { type: "json" }` | Check loader support, `resolveJsonModule`, output location, module caching and whether the file must be reread. |
| Use `import type` or `verbatimModuleSyntax` | Preserve runtime registration, augmentation and metadata. Inspect emitted imports. |
| Replace `paths` with package `imports` | Check both source and compiled entry points. Mappings to `src` can break a package shipping only `dist`. |
| Replace a transformer with Node type stripping | Test the minimum runtime, aliases, decorators, TSX and non-erasable syntax. Keep a separate type check. |
| Switch compiler, lint, test or build tools | Verify plugins, mocks, coverage, watch behavior, code generation, output formats and declarations. Compare measured results before recommending a replacement. |

Use the [configuration guide](tsconfig-and-tooling.md) to diagnose loader failures and migrate compiler options.

## Runtime behavior

| Candidate change | What to verify first |
|---|---|
| HTTP client to `fetch` | Handle non-2xx responses, decoding, empty bodies, headers, interceptors, retries and caller cancellation. A timeout does not undo a write. |
| Async `forEach` to a loop or a promise collection | Decide ordering, concurrency limit and failure behavior. Await all required effects before reporting success. |
| Cancellation flag to `AbortSignal` | Pass the signal to work that observes it. Check already-aborted calls and stale completions. |
| `try/finally` to `using` or `await using` | Verify disposal protocol, cleanup order, pending promises and behavior when both work and cleanup fail. |
| Date library to Temporal | Compare instant versus local date, time zone, DST transitions, end-of-month behavior, parsing and serialization. |
| UUID helper to `crypto.randomUUID()` | Confirm the contract expects a random version 4 UUID and the API exists on the target platform. |
| Mutating `sort` to `toSorted` | Check caller-visible mutation, array identity, comparator and sparse input. |
| Clone helper or JSON round trip to `structuredClone` | Check functions, prototypes, cycles, dates and JSON-specific omission or conversion rules. |
| Deduplication or grouping to `Set`, `Map.groupBy` or `Object.groupBy` | Check identity versus structural comparison, key coercion, order and absent groups. |
| Map initialization to `getOrInsertComputed` | Preserve the difference between a missing key and a stored `undefined`. Keep expensive computation inside the callback. |
| Eager arrays to lazy iterators | Check when data is read, side effects, repeated consumption and early termination. |
| Buffer helpers to `Uint8Array` or `TextEncoder` | Verify encoding, URL-safe alphabet, padding, invalid data handling, and whether a slice copies or shares storage. |
| Environment loader to Node's `--env-file` | Compare precedence, missing files, quoting and expansion. Validate values after loading. |

Exercise one normal case and the edge case most likely to change. Keep the existing behavior when the replacement cannot meet the contract.
