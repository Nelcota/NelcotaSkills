---
name: nelcota-gridlines
description: Audit visual alignment in web interfaces using guides and browser measurements. Use for panel edges, icon or label columns, toolbar control centers, and gaps between cards.
---

# Nelcota Gridlines

Measure the rendered interface before changing code. Use the project's alignment edges, spacing tokens, and breakpoints. If the project has no rule for the area, look for an edge shared with nearby panels or the position most items already align to.

When fixes are requested, adjust the layout and repeat measurements. For an audit, deliver the measurements and proposed fixes.

## Measure

1. Open the screens and states in scope with representative content. Include relevant menus, dialogs, and overlays. Use the widths that matter to the project. Start at 1440 px and 390 px if there is no reference.
2. Run the [Chromium probe](references/execution.md) or paste the output of `node scripts/probe.mts` into the browser console and call `window.__gridlines()`. Use `containers` to select panels by CSS selector and `draw: false` for data only. Check the coverage report or call `window.__gridlinesAudit({ draw: false })` to see matched, measured, and skipped targets.
3. Use the dominant lines to explore a layout. When the project defines a specific alignment, set a [reference element](references/execution.md#explicit-alignment-references) and measure the target against its edge or center. Include the measured and expected values in CSS pixels. With Chromium, use [`--evidence`](references/execution.md#annotated-crops) to attach a labeled crop to each visible finding you report.

For responsive regressions, use a [multi-viewport plan and compare manifests](references/execution.md#responsive-plans-and-comparison). Keep the selectors, states, content, and expectations equivalent between runs. Report an issue as corrected when both runs measured the same elements against the same reference and the new value is within tolerance. For inferred guides, compare the elements supporting the guide as well as its coordinate. Check the reason when the comparison marks an issue unverified.

## Fix alignment

- **Text and controls.** Headings and labels sharing a column follow the same optical edge. A button's box can start before that edge to offset its internal padding and align the label. Account for the actual drawing inside an SVG and the control's transparent border when investigating.
- **Navigation and lists.** Center icons of different widths in the icon column and align labels in the next column. Align section headings with the start of the icon column when that matches the navigation hierarchy. Use the component's nesting inset for nested items.
- **Toolbars and panels.** Compare vertical control centers across different control heights. For horizontal flex rows, the script groups controls in flex order before measuring their rendered centers. Use the screenshot to confirm ambiguous line membership. Check shared edges between the toolbar and the panel below.
- **Card grids.** Pass `spacing: [{ selector: ".cards", row: 20, column: 20 }]` to measure rendered gaps between neighboring layout items. The probe follows open shadow roots, slots and `display: contents` wrappers. Select the grid for gaps between cards and the wrapper for gaps between groups. Specify the expected values for each logical axis and viewport in CSS pixels. Measurements include space created by margins and skip absolutely or fixed-positioned children.

Fix the shared rule, such as container padding, the `gap` token, or component alignment. Preserve intentional spacing, touch targets, and behavior. Repeat measurements for the same states and widths, check the deviations, and report location and before-and-after values. The tolerance is 1 CSS px and uses subpixel measurements. Report partially measured selectors and conflicting expectations. If an axis has no measured pairs, confirm that the selected structure has neighbors along that axis.

Adapted from [pritamux/gridlines](https://github.com/pritamux/gridlines), including the gap check from [PR #3](https://github.com/pritamux/gridlines/pull/3). See the [original MIT license](LICENSE).
