---
name: nelcota-gridlines
description: Measure rendered alignment and spacing in Chromium. Use guides, screenshots, and before-and-after measurements for panel edges, icon columns, toolbar centers, and card gaps.
---

# Nelcota Gridlines

Measure the requested states and widths before editing. Use the project's alignment references, spacing tokens, and breakpoints. Where no rule exists, identify the dominant edge as inferred and confirm that the items should align. Start with 390 and 1440 CSS px if no widths are specified.

## Measure

Run the [Chromium audit](references/execution.md) from a Playwright project with Node 26 and the script's absolute path. Use a fresh folder per run. The default exit code can be 0 even with deviations. Add `--strict` to fail on deviations or diagnostics.

```sh
node "/path/to/nelcota-gridlines/scripts/audit.mts" http://localhost:3000 out 1440 --evidence
```

For an interactive check, run `node scripts/probe.mts` from this skill folder. Paste the emitted JavaScript into the page console and call `window.__gridlines()` for guides or `window.__gridlinesAudit({ draw: false })` for data and coverage. Rerun after scrolling or resizing.

- **Edges and centers.** Use [explicit references](references/execution.md#explicit-alignment-references) for known targets. Align optical text edges, account for padding, borders, and SVG artwork, and compare toolbar centers within the same flex line. Check ambiguous wrapping against the screenshot.
- **Navigation.** Compare icon centers and label starts separately, respecting nesting. Horizontal RTL containers mirror leading and trailing guides. Select an opposite-direction row as its own container if the report flags it.
- **Gaps.** Target the grid for neighboring cards and its parent for groups. Request only axes with neighbors at that width, for example `spacing: [{ selector: ".gallery", row: 20 }, { selector: ".cards", column: 20 }]`. Border-box spacing includes margins and unused track space. Check item stretch before changing CSS gap. The probe follows slots, open shadow roots, and `display: contents`, skipping fixed and absolute children.

## Verify and report

Check coverage for skipped targets, conflicting expectations, and missing pairs. Give the location, viewport, measured and expected CSS pixels, supporting reference, [annotated crop](references/execution.md#annotated-crops) when visible, and proposed fix. Preserve intentional offsets and touch targets.

When fixing a regression, repeat the same selectors, state, content, and expectations in a [responsive plan](references/execution.md#responsive-plans-and-comparison). Confirm a correction only for the same elements and reference within 1 CSS px using unrounded values. For inferred guides, verify the supporting elements too. Resolve diagnostics in either run before comparing a viewport. Report incomplete or unverified results separately.

Adapted from [pritamux/gridlines](https://github.com/pritamux/gridlines), including the gap check proposed in [PR #3](https://github.com/pritamux/gridlines/pull/3). See the [original MIT license](LICENSE).
