---
name: nelcota-design-system-audit
description: Audit a web screen against its design system. Trace spacing tokens, component variants, defaults, and local overrides to the declarations that actually render.
---

# Nelcota Design System Audit

## Establish the reference

Audit one screen at a time. Trace the requested screen to its components, theme, spacing scale, aliases, variants, and defaults. Compare elements with the same purpose. Prefer documented guidance and the shared component contract. When only comparable usages exist, cite them as an inferred convention. Leave unsupported conclusions open.

Plan checks where the winning rule can change. Include relevant state, density, theme, viewport or container boundaries, and mount location. For a code-only audit, identify which conclusions still depend on rendering.

Verify that screen styles cannot change the reference. Trace the winning declarations and inherited tokens on both elements. If a rule can reach both, compare against the shared component rendered without screen CSS under the same theme, density, state and layout conditions. If you cannot isolate it or establish the expected value from the contract, report the match as inconclusive.

## Audit the screen

- **Spacing tokens.** Expand `padding`, `margin`, and `gap` into their relevant longhands. Identify the winning declaration, alias resolution scope, primitive, and computed value per side or axis. Trace the branch actually used, including a `var()` fallback, an invalid substituted value, or the initial value and inheritance rules of a registered property. A literal equal to a token may still violate the project rule for token use.
- **Rendered variants.** Follow the requested props through defaults, wrappers, slots, class merging, and state to the DOM node that renders each property. Compare its computed size, spacing, or visual treatment with the shared component in the same state, theme, and responsive conditions. Treat variant props and DOM attributes as evidence of the selected variant.
- **Overrides.** Identify the winning declaration in the browser and its source. Classify the override as an effective deviation, an inactive rule in the inspected condition, or a supported customization backed by the component contract. Account for layer order, importance, specificity, inline styles, shorthands, and conditional rules.
- **Overlays.** Open the overlay through its real trigger. Identify the live DOM mount and token scope. Compare the trigger, mounted content, and intended theme provider. For a native top-layer overlay, check its actual DOM ancestors to determine inheritance.
- **Verification.** If the cascade, breakpoint, or state could change the finding, inspect the applied rule and computed value in the browser. Near a layout change, measure between rendered edges along the axis where the items are adjacent. Record the actual distance and the computed gap when they differ. Treat documented exceptions as project decisions.
- **State transitions.** When the request includes behavior, trigger the action in the real flow and check the relevant sequence, such as ready, pending, and success or failure. At each step, verify visible feedback alongside busy and disabled semantics. Check that related actions keep their intended variants. Report which states were inspected as snapshots and which transitions were exercised.

For cascade and live overlay mounts, see the [filter-panel audit](references/worked-example.md). For wrappers and state coverage, see the [React composition audit](references/react-composition.md). Rendered distance alone cannot establish which token was used.

## Report findings

Separate coverage from conformance. For each planned combination record browser verified, code only, blocked, unverified, or not applicable, with reasons for gaps. Give the browser-verified count over applicable checks. A confirmed deviation is still a verified check.

Group findings by the responsible rule. Include the affected conditions, current and expected values, file and line for each, evidence type, computed styles when available, and proposed correction. For example, a literal inset matching today's token value may diverge under a density change. Verify by changing the token in an isolated example and observing which elements follow.

Apply fixes only when requested. Remeasure the affected conditions and a neighboring variant to check for unintended changes to shared styles.
