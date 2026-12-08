---
name: nelcota-screen-sheet
description: Discover and capture the screens of a web app at phone, tablet, and desktop sizes, then assemble them into contact sheets. Use for app-wide screen inventories, responsive reviews, or visual regressions after a layout change.
---

# Nelcota Screen Sheet

Show the whole interface at once. One image with every screen at every size reveals what checking one page at a time misses: a screen aligned differently from its siblings, a breakpoint that leaves the tablet layout empty, a state that was never designed.

The script takes the screenshots, builds the sheets and flags what it can measure. Then look at every sheet yourself, because most problems are only visible in the picture.

## Map the screens

1. Use discovery to follow internal links across viewports, read the sitemap, and scan supported project source and build output. Use a current build to recover concrete URLs for prerendered dynamic pages. Check `discovery.source.unresolved` for patterns with no matching capture and reconcile the result with the project's route inventory. Include the error page with `expectStatus: 404`.
2. Include distinct screens and states within a route, such as tabs without URLs, modal steps, validation errors, empty lists, and confirmations. Use a URL or fixture when available. Use `click` when the state needs an interaction.
3. Use an existing Playwright session for signed-in screens or have the user sign in and save a session with `npx playwright codegen --save-storage=state.json <url>`. Run a plan for each relevant role. Keep session files out of version control.
4. Use the project's breakpoints when they differ from the defaults of 390, 768, and 1440 px wide. Add sizes around breakpoints where the layout changes.

## Capture

Start discovery against the running app from its project directory. When running elsewhere or targeting a package inside a monorepo, pass `--project-root <dir>` with the directory containing that app's `package.json`.

```bash
node scripts/sheet.mts http://localhost:3000 - out/screens
```

Use a [plan with `"discover": true`](references/execution.md) to combine discovery with explicit screens, session settings, and custom viewports.

`--allow-actions` lets the script click. A click can submit a form or change data, so use it only on a local or test environment. Screens with `click` are skipped without the flag.

Write output to a temporary or ignored folder. The screenshots can show user data and should not be committed.

## Review

The JSON report flags horizontal overflow (with the innermost elements that cross the edge), unexpected HTTP status, console errors and page errors. Exit code `1` means at least one screen has an issue or failed.

Then open each `sheet-N.png` and read it row by row. Compare each screen with its siblings and each size with the others:

- **Consistency:** the same element (logo, heading, primary button, footer link) sits in the same place and alignment on every screen of a group.
- **Breakpoints:** the middle size uses its width. A tablet layout that is a stretched phone layout, or a desktop layout squeezed into a narrow column, is a finding.
- **Content:** nothing clipped, overlapping, truncated without a way to read it, or wrapped into a single orphaned word.
- **States:** error and empty states keep the layout in place and match the rest of the screen.
- **Leftovers:** development overlays, placeholder text and default framework pages.

Open the single screenshot when a detail is too small to judge on the sheet.

## Report

Send the sheet images to the user, then list findings in severity order with the screen, viewport, issue, and likely cause at `file:line` when available. Reconcile captured URLs and states with the route inventory before calling the review complete. Report discovery warnings, reached limits, and uncaptured routes or states with their reasons. After a requested fix, capture again with the same plan and compare.
