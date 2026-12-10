---
name: nelcota-design-system-audit
description: Audit design system adoption on one web screen. Use to trace padding, margin, and gap to project tokens and check shared component variants, sizes, and defaults when you encounter duplicate styles, one-off values, or local overrides.
---

# Nelcota Design System Audit

Audit one screen at a time. Use the requested route or screen and the states and viewport sizes where the components change. For an audit, deliver findings and proposed fixes. Apply changes when the request includes fixes.

## Establish the reference

1. Find the screen's entry point and follow the components and styles it uses. Locate the spacing scale and shared component variants in the project documentation, theme, aliases, variant definitions, and defaults.
2. Choose the reference based on the element's purpose. Use the documented rule for that context or the API of a shared component that serves the same purpose. When comparable usages are the only evidence, cite them and identify the convention as inferred. Mark findings as inconclusive when the evidence is insufficient.
3. Plan coverage from the conditions in the source. List the components, properties or variant dimensions, and relevant combinations of state, theme or density, viewport, container, and mount. Include the boundaries and interactions that could change the winning rule.

## Audit the screen

- **Spacing tokens.** Expand `padding`, `margin`, and `gap` into their relevant longhands. Identify the winning declaration, alias resolution scope, primitive, and computed value per side or axis. Trace the branch actually used, including a `var()` fallback, an invalid substituted value, or the initial value and inheritance rules of a registered property. A literal equal to a token may still violate the project rule for token use.
- **Rendered variants.** Follow the requested props through defaults, wrappers, slots, class merging, and state to the DOM node that renders each property. Compare its computed size, spacing, or visual treatment with the shared component in the same state, theme, and responsive conditions. Treat variant props and DOM attributes as evidence of the selected variant.
- **Overrides.** Identify the winning declaration in the browser and its source. Classify the override as an effective deviation, an inactive rule in the inspected condition, or a supported customization backed by the component contract. Account for layer order, importance, specificity, inline styles, shorthands, and conditional rules.
- **Overlays.** Open the overlay through its real trigger. Identify the live DOM mount and token scope. Compare the trigger, mounted content, and intended theme provider. For a native top-layer overlay, check its actual DOM ancestors to determine inheritance.
- **Verification.** If the cascade, breakpoint, or state could change the finding, inspect the applied rule and computed value in the browser. Near a layout change, measure between rendered edges along the axis where the items are adjacent. Record the actual distance and the computed gap when they differ. Treat documented exceptions as project decisions.
- **State transitions.** When the request includes behavior, trigger the action in the real flow and check the relevant sequence, such as ready, pending, and success or failure. Verify that the shared variant and required feedback are applied at each step. Report which states were inspected as snapshots and which transitions were exercised. For code-only audits, record which conditions still need browser verification.

Use `nelcota-gridlines` if available to measure a visual difference. Trace the rule back to its source to identify the token or variant responsible.

Use the [filter-panel audit](references/worked-example.md) for cascade, token resolution, and live overlay mounts. Use the [React composition audit](references/react-composition.md) for rendered variants, wrapped spacing, and the coverage matrix.

## Report findings

Report a coverage row for each planned combination. Mark it browser verified, code only, blocked, unverified, or not applicable with a reason. Keep coverage separate from the finding so a verified deviation still counts as verified. Report browser-verified rows against applicable planned rows and disclose any gaps.

For each deviation, show where it appears, the current value or variant, the expected reference, and the proposed fix. Cite the file and line of the rule or prop that produces the current value in **Source**, and of the expected token, variant, or guidance in **Reference**. Set **Evidence** to shared code, documented guidance, or inferred convention, and add computed styles when the browser confirmed the finding. Group occurrences caused by the same rule and retain the affected conditions in **Location**.

| Location | Current | Source | Reference | Evidence | Proposed fix |
|---|---|---|---|---|---|
| Before filter panel, 640 px and wider | `padding-inline: 14px` | `examples/filter-panel.html:106` | `.panel` uses `--panel-inset`, `examples/filter-panel.html:41` | Shared code, computed styles | Remove the override so the panel uses its own inset |
| Export action in the Before toolbar | Primary fill from the default variant | `examples/filter-panel.html:128` | `secondary` for auxiliary actions, `references/worked-example.md:3`; variant at `examples/filter-panel.html:58` | Documented guidance | Use the shared button's `secondary` variant |
