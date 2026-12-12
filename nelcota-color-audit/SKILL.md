---
name: nelcota-color-audit
description: Measure browser contrast for text, placeholders, field boundaries, icons, and focus indicators across themes and hover, focus-visible, or active states.
---

# Nelcota Color Audit

Measure the rendered screen in Chromium. The runner combines computed colors with sampled background pixels. Treat the ratios as evidence for the inspected states. The probe cannot certify a whole screen or determine whether color is the only cue.

## Plan the measurements

Adapt the [settings example](examples/settings.json) to the product's [theme switches, selectors, and viewport](references/playwright.md#plan). A plan of `-` samples the light theme and `body`. Run other widths separately. Use explicit targets for critical states and active styles. Automatic discovery samples one control per detected style for hover and focus.

Run [audit.mts](scripts/audit.mts) by absolute path from the app's Playwright project with Node 26. Choose a fresh output folder for each run.

```sh
node "/path/to/nelcota-color-audit/scripts/audit.mts" http://localhost:3000/settings plan.json out --strict
```

## Interpret the checks

| Check | Runner threshold |
| --- | --- |
| [Text, values, placeholders](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum) | AA 4.5:1, or 3:1 for large text (24 px or 18.67 px bold). AAA 7:1 or 4.5:1 respectively. |
| [Required visual boundaries and icons](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast) | 3:1 against adjacent colors. Confirm which field cue or inline SVG conveys the necessary information. |
| Focus indicator | The probe checks new or changed outlines and rings against adjacent colors at 3:1. Otherwise it compares the focused and unfocused fills and borders at 3:1. Inspect actual keyboard focus for visibility and obstruction even if a browser default passes. |

Check exemptions in context. Exclude decorative text and logos with `ignore`. Verify focus on reachable `aria-disabled` controls. Inspect numbered screenshots for failures and approximate measurements over gradients, shadows, filters, or translucent layers. See [measurement details](references/playwright.md#how-it-measures).

## Report

Read `color-audit.json`. Exit 0 means no failing checks under the selected mode. Exit 1 reports failures and, with `--strict`, also `review`, `unmeasured`, unreached items, missing scopes, or themes with no completed checks in scope. Inspect `coverage.scopeGaps` for the affected themes. Focus checks on ignored or external targets cannot satisfy scope coverage. Exit 2 indicates invalid input or execution failure. Inspect `coverage.notReachedCount` even when the list is truncated.

Report screen, theme, state, target, colors, measured ratio, threshold, and evidence. Identify the owning token or component. Disclose gaps such as images, canvas, video, non-SVG icons, native pickers, frames, closed roots, and nested scrolling. Check color-only signals separately. Repeat the plan after a requested fix.
