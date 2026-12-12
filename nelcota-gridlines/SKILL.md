---
name: nelcota-gridlines
description: Audit rendered UI alignment, padding, spacing, overflow and repeated components in Chromium. Use for responsive layout regressions, optical alignment, token checks, live guides and visual reports with pixel measurements.
---

# Nelcota Gridlines

Capture the requested state before editing. Use the project's spacing tokens, alignment references and breakpoints. Preserve intentional offsets and touch targets.

## Choose a scope

For a general layout audit, run [automatic discovery](references/discovery.md) with the script's absolute path from a Playwright project on Node 26. Use a fresh output folder per run. If the user specifies widths, use those. Otherwise start with phone, tablet and desktop.

```sh
node "/path/to/nelcota-gridlines/scripts/audit.mts" http://localhost:3000 before --auto --sweep 390,768,1440 --html
```

Open `before/gridlines.html`. Filter findings by viewport, category, confidence or CSS. For a responsive defect, sample both sides of the breakpoint. Add `--refine` to narrow transitions when loading and preparing the page repeatedly is appropriate. A clean sample cannot rule out defects between widths.

For a targeted request use [specific rules](references/discovery.md#targeted-rules) in a [responsive plan](references/execution.md#responsive-plans-and-comparison). Omit `--auto` to keep unrelated areas out of the audit.

| Question | Check |
|---|---|
| Do two elements line up? | Use [alignment](references/execution.md#explicit-alignment-references) with one visible reference. Select an inner wrapper for the edge of padded content. |
| Are gaps and insets consistent? | Use `spacing` on the layout parent and `padding` on the box. Compare with CSS tokens or Tailwind units. Check margins, track stretch and distributed space. |
| Does one component differ? | Use `repeat` on peers of the same variant. Compare the same part within each instance. |
| Which row looks off? | Use `containers` to infer guides. Compare icon centers, label starts and toolbar controls separately. Check wrapping and nesting. For text ink use `optical: true`. In horizontal RTL layouts the leading edge is on the right. |

For [live guides](references/discovery.md#live-guides), run `node scripts/probe.mts` from this skill folder and paste the output into the browser console. Call `window.__gridlinesLive({ auto: true })` and stop with `window.__gridlinesStop()`.

## Verify and report

Read `*-coverage.json` for skipped targets, missing pairs and conflicts. Check the [annotated crop](references/execution.md#annotated-crops) against the intended design. Separate explicit deviations from inferred patterns and optical suggestions. Treat computed CSS as evidence for a possible cause. Confirm it in the source or with an isolated change before attributing a defect.

Report the location, viewport, measured and expected CSS pixels, reference, confidence, evidence and likely cause. For example, “At 1440 px the groups are 32 px apart, 12 px over the 20 px token. The second group adds a 12 px top margin.”

When fixing, replay the baseline's `sweep-plan.json` or the original plan with the same state, scroll position and content. Compare both `gridlines.json` files. Check `summary.complete` first. Confirm a fix only for the same elements and reference within 1 CSS px before rounding. Report new or worsened deviations and coverage gaps separately. Use `--strict` for all findings or [`--fail-on-regression`](references/execution.md#responsive-plans-and-comparison) on the comparison for regressions and incomplete verification.

Adapted from [pritamux/gridlines](https://github.com/pritamux/gridlines), including the gap check proposed in [PR #3](https://github.com/pritamux/gridlines/pull/3). See the [original MIT license](LICENSE).
