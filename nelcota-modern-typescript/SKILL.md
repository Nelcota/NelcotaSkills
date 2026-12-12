---
name: nelcota-modern-typescript
description: Implement, debug, or review TypeScript type models, runtime validation, tsconfig, module resolution, and compiler migrations. Use when type safety, inference, emitted code, or compatibility with a runtime or bundler drives the task.
---

# Nelcota Modern TypeScript

Start with the failing example or the contract to preserve. For a snippet, state only assumptions that affect the answer. For project work, find the owning package, its consumers and its actual check, build and run commands. Keep existing conventions and dependencies unless changing them solves a demonstrated problem or the user requests it.

## Follow the relevant path

- **External data.** Keep untrusted input `unknown` until checked. Reuse the project's schema or guard. Distinguish input from parsed output, handle missing and falsy values according to the contract, and select public response fields explicitly. See the [order handler](examples/order-request.mts) and [application patterns](references/patterns.md).
- **Type modeling.** Infer locals and protect public signatures. Use `satisfies` to check a [registry](examples/routes.mts), discriminants for alternative states and `never` to catch missing cases in a [renderer](examples/remote-data.mts). Check assignments through variables as well as fresh literals. Explain any unavoidable assertion or `any` and keep it local. See [inference, narrowing and brands](references/type-system.md).
- **Modules and tooling.** Identify the installed compiler, effective config, resolver, emitter and runtime. Follow one failing import from source to execution. Use the [tooling profiles](references/tsconfig-and-tooling.md) for direct Node execution, emitted packages, bundlers and upgrades. Treat a package-wide ESM switch as a migration.
- **Modernization.** Compare the [behavior of replacements](references/legacy-to-modern.md) before changing an API. Separate fixes supported today from optional upgrades. The [tested baseline](references/compatibility.md) describes these examples only.

## Verify the change

Run the project's type check and exercise the affected path with its real loader or build. Pick checks that would fail under the original bug.

- At a boundary, test accepted and rejected inputs, calls to storage, downstream failure and the response shape.
- For a type contract, check a valid consumer and a misuse. Keep `@ts-expect-error` next to the minimal invalid expression in a checked test. Confirm the diagnostic is the intended one.
- For a module change, run the built entry point and check a consumer against the published layout. Include each supported module format.

For reviews, report concrete findings in impact order with the location, failing case and smallest correction. For implementation, summarize behavior changes and checks run. Identify remaining assumptions or unverified paths.
