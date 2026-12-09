---
name: nelcota-design-system-audit
description: Audit design system adoption on one web screen. Use to trace padding, margin, and gap to project tokens and check shared component variants, sizes, and defaults when you encounter duplicate styles, one-off values, or local overrides.
---

# Nelcota Design System Audit

Audit one screen at a time. Use the requested route or screen and the states and viewport sizes where the components change. For an audit, deliver findings and proposed fixes. Apply changes when the request includes fixes.

## Establish the reference

1. Find the screen's entry point and follow the components and styles it uses. Locate the spacing scale and shared component variants in the project documentation, theme, aliases, variant definitions, and defaults.
2. Choose the reference based on the element's purpose. Use the documented rule for that context or the API of a shared component that serves the same purpose. When comparable usages are the only evidence, cite them and identify the convention as inferred. Mark findings as inconclusive when the evidence is insufficient.

## Audit the screen

- **Spacing tokens.** Trace `padding`, `margin`, and `gap` to the declarations that win on the screen. Resolve aliases, utilities, and conditional values before comparing. A literal that equals a token may still violate project rules requiring token references, even without a visual difference. Choose an existing token by purpose and context. Document the gap when no equivalent exists.
- **Component variants.** Compare props, defaults, and applied styles with the shared definition. Check whether an override changes the size, visual treatment, or hierarchy expected for the component's role. Account for composition, states, and responsive variants. Recommend an existing variant if it serves the same purpose. Describe the missing requirement if the shared component does not cover the case.
- **Verification.** If the cascade, breakpoint, or state could change the finding, inspect the applied rule and computed value in the browser. For code-only audits, report the condition examined and what was left unverified in the browser. Treat documented exceptions as project decisions.

Use `nelcota-gridlines` if available to measure a visual difference. Trace the rule back to its source to identify the token or variant responsible.

Use the [filter-panel audit](references/worked-example.md) for the cascade and breakpoints. Use the [React composition audit](references/react-composition.md) for component wrappers, semantic tokens, and ready, disabled, and loading states.

## Report findings

For each deviation, show where it appears, the current value or variant, the expected reference with evidence, and the proposed fix. Identify whether the reference comes from shared code, documented guidance, or an inferred convention. Cite files and line numbers for the source and the reference. Group occurrences caused by the same rule. Include the screen, states, and viewport widths checked, along with any inconclusive findings.

| Location | Current | Project reference | Proposed fix |
|---|---|---|---|
| Desktop filter panel | `padding-inline: 14px` in the screen CSS | The shared panel sets its inset through `--panel-inset` | Remove the override so the panel uses its own inset |
| Export action in the toolbar | A local style gives it the primary button fill | The button guide specifies `secondary` for auxiliary actions in this toolbar | Use the shared button's `secondary` variant |
