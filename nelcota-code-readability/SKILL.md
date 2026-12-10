---
name: nelcota-code-readability
description: Improve the readability of existing React, JSX, and TypeScript. Use for formatting, readability reviews, small behavior-preserving refactors, or configuring Oxlint to enforce specific spacing rules.
---

# Nelcota Code Readability

## Decide what the request allows

- **Format** when the request is about layout, spacing, wrapping, or indentation. Keep the same expressions, declarations, order, and JSX tree. Verify that any whitespace changes preserve the rendered text.
- **Review** when asked how to improve a snippet. Point to the expression, decision, or group that is hard to follow and show the proposed edit. If an improvement depends on code outside the snippet, identify the contract to verify and give a version that preserves the visible behavior when one is useful.
- **Refactor** when asked to improve the code itself. Start with what the reader needs to trace, such as which UI state wins, which arguments reach a callback, or which checks must pass before a calculation. Make the smallest change that clarifies that point. Keep the change local unless a helper or component can name a distinct responsibility and makes the original function easier to follow.
- **Enforce with Oxlint** when requested. Follow the [Oxlint setup](references/oxlint.md) for checks the project's formatter can preserve.

Read the project's code-style guide, effective formatter and lint configuration, and a nearby example of the same kind of code. Follow the user's requested style within the layout accepted by those checks. Use the defaults below where the project leaves a choice open. If a required check conflicts with the requested style, identify the check and use its accepted layout.

## Make the layout show the structure

- Group consecutive statements that do one job. Use a blank line at transitions such as validation to setup, setup to calculation, or calculation to the final return. Apply the same approach to hooks, derived values, handlers, and JSX. Keep related intermediate values together and preserve hook order.
- Wrap a long declaration, call, destructuring pattern, union, or JSX opening tag at item boundaries. Keep short expressions and signatures compact. Use one parameter or prop per line when the list needs wrapping. Keep `return (` together when returning multiline JSX.
- In JSX, separate siblings that have distinct jobs, such as the header, form, and back link or the field, form error, and submit action. Keep a checkbox next to its label and a heading next to its description. Apply the rule by role at every level, including inside custom components. Keep the existing tree and preserve significant whitespace in inline prose and whitespace-sensitive content. See the [auth form](references/examples.md#nested-auth-form-with-custom-components) and [inline text](references/examples.md#text-around-inline-jsx).
- Start a block with its first statement and end it after its last statement, unless the project uses padding at block edges. Use blank lines between stages. For JSX container edges, callback openings, and action labels, follow the project's convention and keep the layout its formatter preserves. Let configured formatters own import and utility class ordering. Review any change to side-effect imports or ordered class composition.

## Simplify behavior-preserving code

- **Forwarding callbacks.** Inspect the receiver or its documented contract before passing a prop directly. Verify the argument list, how the return value is used, binding, and any relevant dependency on callback identity. A callback typed as returning `void` can still return a value at runtime. Keep a visible adapter when it selects or normalizes arguments or discards the result, and keep the original wrapper when the contract is unknown. See the [checkbox field](references/examples.md#checkbox-field-with-a-forwarded-callback).
- **JSX branches.** Keep a simple conditional at its point of use. When several alternatives obscure which state wins, use guard returns in the existing render path. If the alternatives sit inside a persistent wrapper, a local function with guard returns keeps the wrapper and its state in place. Preserve hook order and lazy work. Select related props such as a progress number and its label together when they describe the same state. See the [results panel](references/examples.md#results-panel-with-prioritized-states) and [step progress](references/examples.md#step-progress-with-related-props).
- **Validation guards.** Keep straightforward checks inline. Name a predicate when several checks express one domain rule and the name explains why they belong together. Evaluate it at the original location, preserve short-circuiting and error order, and confirm that TypeScript still narrows the values used after the guard. See the [inventory validation](references/examples.md#typescript-inventory-validation-inside-a-loop).
- **Repeated conditions.** Group related assignments under one guard when the condition stays stable, evaluation order is preserved, and the defaults are easy to see. A short ternary is suitable for one value with two simple outcomes. See the [shared quiz condition](references/examples.md#typescript-quiz-summary-with-one-shared-condition).
- Keep comments that explain a constraint or an intent the code cannot show. In a readability refactor, trim comments that restate an immediately visible operation. Keep directives attached to the code they affect. In form JSX, preserve field bindings, validation timing, focus and accessible name or description relationships when reorganizing code.

## Verify the result

Use the project's scoped formatter, then inspect the final diff. For formatting, check JSX text and syntax-sensitive line breaks. For a refactor, check types and exercise the boundary that changed. For branches, cover competing conditions and verify that the skipped branches stay unevaluated. For callbacks, verify the arguments and result at the call site. For lint configuration, verify a representative violation, its fix, and the lint result after formatting. Report any verification that was limited by the available source.
