---
name: nelcota-code-readability
description: Format, review, or refactor existing React, JSX, and TypeScript for readability while preserving behavior. Includes schema and configuration layout and Oxlint spacing rules.
---

# Nelcota Code Readability

## Match the scope

- **Format** only the requested range or files. Preserve expressions, declarations, order, JSX tree, props and spreads, template contents, and rendered text. Skip the refactoring guidance.
- **Review** the point where a reader loses track of a decision or data flow. Show a local edit and name any contract that the supplied snippet cannot establish.
- **Refactor** the requested code around that decision. Extract a helper or component when it names a distinct responsibility and shortens the path the reader must trace.
- **Enforce spacing** with the [Oxlint setup](references/oxlint.md) when requested. Check a violation, its fix, and the lint result after formatting.

Inspect project guidance, effective formatter and lint settings, and a nearby example. Check the scope of write scripts before running them. Follow the requested style where supported and explain conflicts with required checks.

## Show structure through layout

- Separate stages such as validation, setup, computation, and return. Keep related values together, preserve hook order, and follow project conventions for padding at block edges.
- Group adjacent properties of long schemas and configurations by purpose. Keep comments with their group and preserve order, including generated columns and ordered lists. Reorder only in a refactor when the consumer treats items as a set. See [table schema](references/examples.md#table-schema-with-column-groups).
- Wrap declarations, parameters, unions, destructuring, and props at item boundaries. Keep short expressions compact. Check any formatter-driven reordering of side-effect imports or composed classes.
- Group JSX siblings by role at each level. Separate the header, form, and back link while keeping labels with fields and headings with descriptions. Preserve significant whitespace in [inline prose](references/examples.md#text-around-inline-jsx), field bindings, validation timing, accessible names, descriptions, and focus. See [nested auth form](references/examples.md#nested-auth-form-with-custom-components).

## Preserve the contract during refactors

| Change | What to check |
| --- | --- |
| [Forward a callback](references/examples.md#checkbox-field-with-a-forwarded-callback) | Inspect arguments, return value, binding, and identity at the receiver. A `void` type can mask a runtime return. Keep adapters that select arguments or discard results, and wrappers with unknown contracts. |
| [Simplify JSX branches](references/examples.md#results-panel-with-prioritized-states) | Test competing states and skipped work. Keep hooks unconditional and persistent wrappers mounted. Use guards inside a local render function if needed. Select [related props](references/examples.md#step-progress-with-related-props) together. |
| [Name a guard](references/examples.md#typescript-inventory-validation-inside-a-loop) or [combine checks](references/examples.md#typescript-quiz-summary-with-one-shared-condition) | Preserve narrowing, short-circuiting, defaults, and error precedence. Reuse a condition only when its value and effects stay stable between reads. |
| [Simplify options or extract hooks](references/examples.md#auth-configuration-with-shared-hooks-and-optional-options) | An explicit `undefined` key can override a default that an omitted key preserves. Recover contextual callback types from the option or keep it inline. Replacing `() => Promise.resolve(compute())` with an async function turns synchronous throws into rejections. |
| [Extract a builder](references/examples.md#schema-with-a-repeated-foreign-key-column) | Follow local factory patterns, create a fresh instance per use, and compare generated output or migrations. Keep one-off variations inline. |

## Check the diff

For edits, run the scoped formatter and inspect the final diff. Keep `return (` together. Inspect lines beginning with `(`, `[`, or a template literal after statements without semicolons. Check JSX text and directive placement, including `@ts-expect-error`. Preserve comments explaining constraints. For refactors, type-check and exercise the affected contract. State what could not be verified.
