---
name: nelcota-ui-review
description: Review web interface polish one dimension at a time, with browser verification. Use to review a screen or a specific aspect such as focus, control states, menus, contrast, themes, responsiveness, animation, or scrolling.
---

# Nelcota UI Review

Review states that are easy to miss in the main flow, including hover, keyboard focus, busy buttons, read-only fields, dark mode, keyboard scrolling, and trackpad gestures. Check one dimension at a time and verify fixes in the browser.

## Principles

1. **One dimension at a time.** Review the dimension requested or follow the order below. Check the screens in scope, record findings, and make fixes when requested.
2. **Use observable evidence.** Measure contrast and alignment or reproduce a sequence of clicks and keystrokes. Compare results before and after a fix.
3. **Check relevant themes and widths.** For a broad review of a responsive app with two themes, cover light and dark themes, desktop, and 320–390 px. Use `forced-colors: active` for borders, focus, or control states.
4. **Fix the shared source.** Correct a wrong token at its definition and bring inconsistent components back to the shared rule.
5. **Follow project conventions.** Read `CLAUDE.md` or `AGENTS.md` for the palette, fonts, type scale, and project-specific restrictions.
6. **Prefer built-in platform features.** Consider `:focus-visible`, `:user-invalid`, `light-dark()`, `accent-color`, `scrollbar-color`, `scrollbar-gutter`, `<dialog>`, the Popover API, `text-wrap: balance`, and `field-sizing` before adding a dependency.

## Review order

Check foundational rules before dependent details. For example, settle the palette before reviewing shadows.

| # | Dimension | Main question |
|---|---|---|
| 1 | Browser defaults | Do selects, scrollbars, selection, autofill, spinners, and search clear buttons fit the interface? |
| 2 | Hover, focus, and press | Do controls respond to the pointer, keyboard, and clicks, with consistent focus rings? |
| 3 | Disabled, busy, and read-only | Does an unavailable control clearly show and enforce that state? |
| 4 | Placeholders, loading, and empty states | Does each waiting, empty, or unset state have appropriate feedback and announcements? |
| 5 | Errors and alerts | Can people distinguish errors from success without color alone? |
| 6 | Tooltips and dialogs | Do tips and dialogs follow the app's style, manage scrolling, and restore focus? |
| 7 | Menus and popovers | Do overlays use consistent panels, items, corner radii, and trigger spacing? |
| 8 | Tables and lists | Do rows and cards show focus, do tables have names, and can users read truncated text? |
| 9 | Forms and field boundaries | Are fields identifiable, do they have hover feedback, and are read-only fields clearly marked? |
| 10 | Buttons and links | Do links have a signal beyond color, and do buttons have a clear hierarchy? |
| 11 | Icons and images | Do icons keep their size beside long text, and do images have dimensions, aspect ratios, and appropriate `alt` text? |
| 12 | Typography | Are sizes in `rem`, line heights unitless, headings balanced, and mobile text inputs at least 16 px? |
| 13 | Color and contrast | Do text, state indicators, and essential graphics meet applicable contrast thresholds? |
| 14 | Shadows and elevation | Do a few meaningful elevation levels remain visible in dark mode? |
| 15 | Spacing and alignment | Do headings, lists, and controls share an edge and consistent vertical rhythm? |
| 16 | Animation and transitions | Does each movement serve a purpose and follow `prefers-reduced-motion` and project rules? |
| 17 | Cursors and scrolling | Does the cursor signal the available interaction, does focus stay visible, and does the layout stay stable? |
| 18 | Canvas gestures | Can users pan with two fingers and pinch to zoom on applicable surfaces? |

Read the relevant section of the [review checklist](references/checklist.md) before starting.

Use these references during the review.

- [Checklist](references/checklist.md) covers checks and common pitfalls by dimension.
- [Browser verification](references/verification.md) provides console probes for measurements.
- [Automation](references/automation.md) provides Playwright checks for regressions.

## Review workflow

1. **Inventory.** Identify components and screens affected by the dimension. Include less common states such as empty, error, loading, read-only, disabled, selected, and active menu items.
2. **Measure in the browser.** Open the app and use [browser verification](references/verification.md). Record evidence such as a field border measuring 1.3:1 in light mode.
3. **Fix.** Use a shared rule for each issue. Prefer tokens and selectors such as `:hover`, `:focus-visible`, `:active`, `[aria-disabled="true"]`, `[aria-busy="true"]`, `:read-only`, and `[data-state]`.
4. **Verify.** Repeat measurements in the scenarios in scope. Navigate with the keyboard when the change affects focus or interaction.
5. **Automate.** Use the existing suite or [Playwright examples](references/automation.md) when tests are requested or address a specific regression.
6. **Report.** State where the issue occurs, the evidence, and the proposed fix. Include the result after fixing it and identify unverified scenarios.
7. **Commit.** When requested, group changes by dimension or logical fix.

## Quick checks

- Use a consistent focus `outline` with `outline-offset` and 3:1 contrast. Check neighboring menu items, clipping caused by `overflow: hidden`, and visibility in forced colors.
- Use `@media (hover: hover)` for hover styling that should apply only when the primary input can hover.
- Use `aria-disabled="true"` for an unavailable control that needs to remain focusable, and block mouse and keyboard activation. Use `aria-busy="true"` to signal an ongoing update. Disable the action during the update when the flow requires it.
- For WCAG AA, measure 4.5:1 for ordinary text, 3:1 for large text, and 3:1 against adjacent colors for essential indicators of active controls and graphics. Composite translucent colors before measuring. [Text contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) · [Non-text contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)
- Define a small set of neutral colors per theme with `light-dark()`. Reuse tokens for nearly identical colors.
- Use a small elevation scale. A 1 px border can keep a dark overlay distinct from its dark background.
- Share a page alignment edge through `--page-inset`. Document optical adjustments that depart from the spacing scale.
- Set `scroll-padding` on the element that scrolls.
- Use a text input `font-size` of at least 16 px on small screens to avoid focus zoom on iOS.
- Set `flex: none` on icons that should keep their size beside long text.

## Common pitfalls

- Keep reviews and commits focused on a single logical change.
- Preserve a visible replacement whenever overriding the default focus outline.
- Give icon-only buttons an accessible name with `aria-label`.
- Simplify the existing visual hierarchy before adding animation, shadow, borders, or color.
- Measure in the browser and verify each theme in scope.
