---
name: nelcota-modern-typescript
description: Implement or review TypeScript models, runtime schemas, module resolution, compiler configuration, and migrations. Use when type safety or compiler and runtime compatibility drive the decision.
---

# Nelcota Modern TypeScript

## Establish compatibility

For project changes, inspect the package, lockfile, effective tsconfig and extends chain, installed compiler, and actual CI and deployment runtimes. Identify who resolves modules and emits JavaScript. For isolated snippets, state only the assumptions that affect the solution.

Keep the existing validation library, test runner, module system, and conventions within scope. Separate required upgrades from changes that work today. Compiler acceptance and runtime support are independent checks.

## Choose the relevant path

- **External inputs.** Treat HTTP, JSON, storage, environment, and queue data as `unknown` until validated. Reuse an existing schema or guard and derive types from it. Distinguish malformed data, invalid fields, and downstream failures. Check missing, empty, and zero values against the field's contract. See the [order request handler](examples/order-request.mts) and [application patterns](references/patterns.md).
- **Type modeling.** Infer local values. Annotate public boundaries where inference would leak implementation details. Use `satisfies` to check a [route registry](examples/routes.mts) while retaining its keys. Model exclusive states with discriminants and check exhaustiveness with `never` as in the [state renderer](examples/remote-data.mts). Narrow optional values and caught errors. Justify any unavoidable `any` or assertion at the boundary. Consult the [type system guide](references/type-system.md) for generics, brands, predicates, and inference.
- **Modules and tools.** Match the [tooling profile](references/tsconfig-and-tooling.md) to the runtime. For native stripping, check `erasableSyntaxOnly`, type-only imports, and real source extensions. For emitted Node ESM, verify the emitted paths, preserving working `.js` specifiers or configuring relative extension rewriting when needed. Respect bundler resolution and legacy decorator requirements. Treat package-wide ESM changes as migrations.
- **Modernization.** Compare [legacy replacements](references/legacy-to-modern.md) against actual semantics. Check mutation, identity, error causes, cancellation, resource disposal, and calendar or time-zone behavior as applicable. Prefer supported platform APIs before adding dependencies. The [tested baseline](references/compatibility.md) applies to these examples.

## Verify and report

Type-check with project settings and run the affected path with its actual loader or build. For a boundary, exercise a valid input and a rejected input and check whether side effects occurred. For state modeling, check that impossible combinations fail to type-check. For a migration, verify consumers of the emitted modules.

In a review, lead with correctness and type safety, then modeling, compatible modernization, and relevant style. Give the location, impact, and smallest correction. Identify assumptions or checks still outstanding.
