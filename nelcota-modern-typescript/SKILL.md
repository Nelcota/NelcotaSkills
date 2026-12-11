---
name: nelcota-modern-typescript
description: Guide TypeScript implementation, review, and modernization, including type modeling, data validation, ESM, tsconfig, and tooling. Use to choose language features and adapt code or configuration to the project's compiler and runtime.
---

# Nelcota Modern TypeScript

## Diagnose the project first

1. Read `package.json`, the lockfile, `tsconfig.json` and its extends chain. Confirm the installed compiler with the project command and check the effective settings when inheritance changes the result.
2. Identify the runtime in CI and deployment and the supported Node or browser targets. Determine who handles emission and module resolution, such as Node TypeScript stripping, a bundler, or `tsc`.
3. Pick the closest profile in [TSConfig and tooling](references/tsconfig-and-tooling.md). Keep the current profile where possible and identify proposals that require a compiler, runtime, or tooling upgrade. See the [tested baseline](references/compatibility.md) when reproducing these examples.

## Checked examples

The repository's `npm run check` type-checks and tests the [order request handler](examples/order-request.mts), [route registry](examples/routes.mts), and [discriminated state renderer](examples/remote-data.mts). The order handler uses Zod 4. The other examples use TypeScript and Node.js alone.

The order handler exports a function and has no entry point of its own. For a global installation, run its test from the source checkout with the locked dependencies. See [how to run the examples](references/compatibility.md#run-the-examples).

## Principles

1. **Validate at runtime boundaries.** Validate HTTP, environment variables, files, queues, `JSON.parse`, and `localStorage` with a schema library such as Zod 4, Valibot, or ArkType. Derive the type from the schema. Treat external data as untrusted until validation succeeds. For the rules of one field, such as what counts as missing, whether `0` is valid, or inclusive bounds, use `nelcota-null-checks`.
2. **Use erasable syntax for type stripping.** Enable `erasableSyntaxOnly: true` to catch constructs such as `enum`, namespaces with runtime values, parameter properties, and `import x = require()`. Check the target runtime's JavaScript syntax and APIs separately.
3. **Use ESM.** Set `"type": "module"` and `verbatimModuleSyntax: true`. Use `import` and `export` for values and `import type` for types. Use CommonJS when required by a system you cannot change.
4. **Infer locally and annotate boundaries.** Annotate parameters, return types of exported functions, and central data structures. Let the compiler infer the rest. Prefer `satisfies` when you need to check a shape while preserving narrower types.
5. **Model valid states explicitly.** Use discriminated unions and exhaustive `never` checks to express state transitions.
6. **Prefer platform APIs.** Consider `fetch`, `structuredClone`, `crypto.randomUUID()`, `Temporal`, `Object.groupBy`, `AbortSignal.timeout`, `util.parseArgs`, `util.styleText`, and `fs.glob` before adding a dependency.
7. **Compose functions, data, and modules.** Use classes when encapsulated state and identity matter, as with a client that owns a connection.
8. **Default to immutability.** Use `const`, `readonly`, `as const`, and nonmutating methods such as `toSorted`, `toSpliced`, `with`, and `toReversed`.

## Quick rules

- Prefer `unknown`. Explain any necessary use of `any` in a comment.
- Handle missing values or adjust their types before using them. Avoid non-null assertions that silence a compiler error.
- Use `type` for unions, aliases, and derived types. Use `interface` for object shapes intended for extension. Follow project conventions and avoid the `I` prefix.
- Use `as const` objects and derived value unions for sets of named values.
- Preserve error causes with `throw new Error(msg, { cause })`. Use named error classes or a `Result` for expected domain failures. Narrow `unknown` in `catch` with `instanceof Error`, or with `Error.isError(e)` when the project's `lib` types it (`esnext` on TS 7.0, `es2026` on TS 7.1+).
- Propagate `AbortSignal`, handle promises with `no-floating-promises`, and use `Promise.withResolvers()` when a promise needs external resolution.
- Use `using` or `await using` with `Symbol.dispose` or `Symbol.asyncDispose` to close files, locks, connections, and spans.
- Use `Temporal` for calendar logic. Use `temporal-polyfill` where the runtime lacks support. Avoid `moment` and `Date` for new calendar logic.
- In Node projects that run TypeScript directly, use the real extension, such as `./user.ts`. Configure `rewriteRelativeImportExtensions` when emitting JavaScript from the same sources. Preserve an existing `.js` import convention when it points to the emitted files. Follow the project's resolution settings when using a bundler.
- Use TC39 decorators with a compiler or bundler that transforms them, or with a runtime that supports them natively. Node 26 rejects decorator syntax when running TypeScript directly. Reserve `experimentalDecorators` and `emitDecoratorMetadata` for integrations that require legacy behavior.

## Reference files

Read the reference relevant to the task.

- [TSConfig and tooling](references/tsconfig-and-tooling.md) covers `tsconfig.json`, `package.json`, scripts, running TypeScript directly, linting, tests, builds, TS 7, and ESM migration.
- [Type system](references/type-system.md) covers `satisfies`, `const` type parameters, `NoInfer`, inferred predicates, brands, template literals, utility types, and exhaustive unions.
- [Application patterns](references/patterns.md) covers boundary validation, results and errors, state modeling, dependency injection without a framework, cancellation, resources, iterators, Temporal, and modules.
- [Legacy to modern](references/legacy-to-modern.md) provides replacements for reviewing or refactoring existing code.

## Existing projects

When editing an existing project, keep the changes focused on the requested scope.

- Follow the existing style, validation library, and test runner unless the user requests a change.
- Use these patterns for new code when the project configuration supports them.
- Mention relevant legacy patterns outside the task scope without expanding the refactor.
- Identify required upgrades or compatibility measures for features such as `using` or `Temporal`.

## Review output

Group TypeScript findings by impact.

1. **Correctness and type safety** covers bugs, leaked `any`, unchecked external data, and floating promises.
2. **Modeling** covers representable impossible states and overly broad types.
3. **Modernization** includes replacement code for legacy patterns.
4. **Style** covers issues that affect the task.

For each finding, state the issue, explain its impact, and show corrected code.
