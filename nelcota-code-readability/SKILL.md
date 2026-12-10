---
name: nelcota-code-readability
description: Format React, JSX, and TypeScript for readability. Use when asked to review or improve blank lines, indentation, line wrapping, or the visual grouping of code in components, functions, and types.
---

# Nelcota Code Readability

## Choose the layout for the request

- For formatting edits, stay within the requested files or ranges. Preserve names, declarations, and control flow. For a review, point to the relevant location and show the proposed layout.
- Check the applicable `AGENTS.md`, formatter and linter settings, package scripts, and nearby files. Use an explicit user preference where given, follow established project conventions for the remaining choices, and use this skill's defaults where the project leaves a choice open. Treat a repeated local convention as evidence of project style. A required formatter or linter check can constrain the final layout. If it conflicts with a requested layout, identify the rule and where it applies.

## Use blank lines to show related work

- Add one blank line when the next group does a different job. Keep statements that form one step together.
- In React, use the same rule between hooks, derived values, handlers, and the JSX return. Preserve hook order and placement relative to early returns. Separate peer declarations, such as a props type and its component, and keep comments with the code they describe.

## Wrap TypeScript and JSX at natural boundaries

- Keep short signatures and calls on one line when they fit the project style. For a multiline TypeScript signature, put one parameter per line, keep those lines consecutive, and align the closing `)` with the start of the declaration. Use the project's punctuation conventions. Break long calls, object literals, and destructuring at item boundaries. In a long chain, wrap at method boundaries.
- Put each member of a long union on its own line. Keep discriminants easy to spot in multiline object members. Keep compact unions inline when their members fit comfortably.
- Use one prop per line when a JSX opening tag needs wrapping or the user asks for it. Indent multiline children by one level and align siblings. Start a multiline JSX return with `return (` on the same line.
- Keep short guards inline, with their body indented beneath them. When a compound expression needs wrapping, place its `&&` or `||` clauses on separate lines at the same indentation level. Keep a callback's expression together and align the branches of multiline conditionals.

## Make guards and shared conditions easy to scan

- For a readability refactor or a before-and-after example that includes one, use a descriptive boolean for a guard that combines several checks to establish one domain rule. Name the invalid state the error describes, such as `hasInvalidReservedQuantity`, and follow it with a short `if` that uses the name. See [inventory validation inside a loop](references/examples.md#typescript-inventory-validation-inside-a-loop) and the [time summary](references/examples.md#typescript-time-summary-with-a-named-validation-condition).
- Evaluate each named condition where the original guard ran. Keep it after any guard it depends on, and keep validation order, short-circuit evaluation, and error messages intact. For a whitespace-only request, keep the existing expressions and apply line wrapping in place.
- Preserve TypeScript's narrowing after the guard. Keep the original inline guard if extracting a boolean loses narrowing, as can happen with an optional object property. If a local value already captures the property at the same point in the flow, check whether narrowing that value preserves the behavior. Run the project's type check after changing a guard that narrows a type.
- In a readability refactor, group related calculations behind one `if` when the shared condition stays stable across those calculations and each result has a clear default. Keep the defaults together before the `if` and preserve evaluation order. A short ternary works well for a single result with two simple alternatives. See the [TypeScript quiz summary](references/examples.md#typescript-quiz-summary-with-one-shared-condition).

## Apply the default TypeScript spacing

Use the [summarizeTimeEntries `After`](references/examples.md#typescript-time-summary-with-a-named-validation-condition) wherever the project leaves TypeScript spacing open. Apply these blank lines automatically in the code being formatted.

- Leave one blank line after the body's opening `{` when a multiline signature leads into validation.
- Separate validation, setup, accumulation, final calculations, and the return with one blank line where those stages exist. Keep related assignments together and leave a blank line between distinct guards.
- Leave one blank line immediately after the opening `{` of a `for` loop with a multiline body, before its first statement. Within the loop, use one blank line between different steps, such as an unconditional update and a separate conditional update. Keep a simple `if` next to its body and the final statement next to the loop's closing brace.

## Apply the default JSX spacing

Use the [contact directory](references/examples.md#react-component-with-hooks-derived-values-and-handlers) as the spacing model at each JSX nesting level. When the required formatter normalizes any of these placements, use the layout that survives a format pass. The [nested auth form](references/examples.md#nested-auth-form-with-custom-components) shows how to keep functional sibling groups visible in Oxfmt output.

- Leave one blank line just inside both edges of a multiline JSX container with block content. Apply this by role to intrinsic and custom elements, including stacks, forms, and wrappers around a single block child or render prop. Keep short leaves such as headings, labels, list items, and text links compact. Preserve existing text nodes wherever whitespace affects the rendered result, including inline prose, `<pre>`, and content styled with `white-space: pre-wrap`. Apply the spacing to the existing element tree.
- Leave one blank line between sibling groups with different purposes, such as a mascot, header, form, and back link. Inside a form, separate fields, standalone form feedback, and submit actions. Keep closely related siblings on consecutive lines, such as a heading and its description or a label and its input.
- Keep opening tags for simple fields on one line when they fit comfortably. For a standalone action with several props, use one prop per line. Put one blank line after the opening `>` and before the button text, keeping the text next to the closing `</button>`.
- When a multiline callback returns JSX in parentheses, leave one blank line immediately after its opening `(` and before the returned JSX. This applies to callbacks passed as children, such as `{(field) => (`, as well as `map` callbacks. Keep the returned element next to the callback's closing line, such as `)}` or `))}`.

## Preserve meaning and verify the diff

- Keep statement and import order, public interfaces, and JSX prop and spread order. Preserve template literal contents and confirm that line-sensitive directives such as `@ts-expect-error` still apply to the intended code.
- Use the existing formatter when it can run on the requested scope. Inspect package scripts before running write or autofix commands. Review the diff for unrelated edits and check syntax-sensitive boundaries such as a newline after `return` or before a line starting with `(` or `[`. Verify the final layout after formatting. If a required formatter removes a blank line, keep its output and use the spacing it preserves. Restore the skill's defaults after optional formatting only where the project leaves spacing open.
- Use the relevant lint or type check when changes touch syntax-sensitive boundaries. If edits move text across JSX lines, check the rendered text as well. Use an explicit space where a newline would remove one. See [text around inline JSX](references/examples.md#text-around-inline-jsx).
- After grouping calculations under an `if`, verify a case that uses the defaults and a case that runs the calculations.

See [all before-and-after examples](references/examples.md), including TypeScript unions.
