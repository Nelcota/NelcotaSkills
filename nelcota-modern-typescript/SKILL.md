---
name: nelcota-modern-typescript
description: Guide TypeScript implementation, review, and modernization, including type modeling, data validation, ESM, tsconfig, and tooling. Use to choose language features and adapt code or configuration to the project's compiler and runtime.
---

# Nelcota Modern TypeScript

Use current TypeScript and runtime features. Check older patterns such as enums, namespaces, `ts-node`, `moment`, broad `lodash` usage, `require`, `baseUrl`, and `experimentalDecorators` before carrying them into new code.

## Version reference

| Component | Status in December 2026 |
|---|---|
| TypeScript | **Repository examples are checked with TypeScript 7.0.2 on Node.js 26.** Guidance that uses the TS 7.1 RC is marked separately. Check your compiler before adopting `es2026` in `target` and `lib`, import attributes in module declarations, or the new compiler API. [Microsoft release notes](https://devblogs.microsoft.com/typescript/announcing-typescript-7-1-rc/) |
| Node.js | **Default: Node 26**, in Active LTS since October 2026. Node 24 is the minimum supported Maintenance LTS line. Node 26 supports native type stripping for `.ts`, `require(esm)`, global `Temporal`, `using` and `await using`, `--env-file`, `--watch`, and `node:test`. |
| JavaScript | **ES2026** (`lib: es2026`) includes `Error.isError`, `Array.fromAsync`, `Math.sumPrecise`, `Iterator.concat`, `Map/WeakMap.getOrInsert(Computed)`, `Uint8Array.fromBase64/toBase64/fromHex/toHex`, `JSON.rawJSON`, and `using`/`await using`/`DisposableStack`. ES2025 provides iterator helpers, `Set` methods, `Promise.try`, `RegExp.escape`, and import attributes and JSON modules. Use `lib: esnext` for `Temporal` and proposals such as `Promise.allKeyed`, `Iterator.zip`, `.chunks()`, `import source`, and `import … with { type: "text" \| "bytes" }`. |

**Versions for new projects and migrations.** Check `npm view typescript dist-tags` and confirm runtime and tooling compatibility. Use the `rc` tag to reproduce the 7.1 examples while that version is a prerelease and mention its status. Use `latest` once the stable version supports the required features.

For existing code, start with the versions in `package.json`, the lockfile, and `tsconfig.json`. Explain when a requested feature requires an upgrade.

## Checked examples

The repository's `npm run check` type-checks and tests the [order request handler](examples/order-request.mts), [route registry](examples/routes.mts), and [discriminated state renderer](examples/remote-data.mts). The order handler uses Zod 4. The other examples use TypeScript and Node.js alone.

## Principles

1. **Validate at runtime boundaries.** Validate HTTP, environment variables, files, queues, `JSON.parse`, and `localStorage` with a schema library such as Zod 4, Valibot, or ArkType. Derive the type from the schema. Treat external data as untrusted until validation succeeds.
2. **Use erasable syntax.** Enable `erasableSyntaxOnly: true` and avoid `enum`, namespaces with runtime values, parameter properties such as `constructor(private x)`, and `import x = require()`. This lets Node, Bun, and Deno run TypeScript directly without transformation.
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
- Preserve error causes with `throw new Error(msg, { cause })`. Use named error classes or a `Result` for expected domain failures. Narrow `unknown` in `catch` with `Error.isError(e)` or `instanceof`.
- Propagate `AbortSignal`, handle promises with `no-floating-promises`, and use `Promise.withResolvers()` when a promise needs external resolution.
- Use `using` or `await using` with `Symbol.dispose` or `Symbol.asyncDispose` to close files, locks, connections, and spans.
- Use `Temporal` for calendar logic. Use `temporal-polyfill` where the runtime lacks support. Avoid `moment` and `Date` for new calendar logic.
- In Node projects that run TypeScript directly, use the real extension, such as `./user.ts`. Configure `rewriteRelativeImportExtensions` when emitting JavaScript from the same sources. Preserve an existing `.js` import convention when it points to the emitted files. Follow the project's resolution settings when using a bundler.
- Use TC39 standard decorators (TS 5.0+). Reserve `experimentalDecorators` and `emitDecoratorMetadata` for legacy integrations.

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
