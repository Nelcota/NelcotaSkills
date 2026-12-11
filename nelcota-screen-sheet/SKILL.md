---
name: nelcota-screen-sheet
description: Discover and capture the screens of a web app at phone, tablet, and desktop sizes, then assemble them into contact sheets. Use for app-wide screen inventories, responsive reviews, or visual regressions after a layout change.
---

# Nelcota Screen Sheet

Capture discoverable routes and planned states across viewports, then review the contact sheets for layout and state differences. Use the coverage manifest to verify what was captured and identify gaps.

## Map the screens

1. Use discovery to follow internal links across viewports, read the sitemap, and scan supported project source. Set `basePath` for applications mounted under a URL prefix when the entry URL does not identify the mount. Dynamic pages can be recovered from live app data or a matching build. Reconcile the captured instances with the project's route inventory. Include the error page with `expectStatus: 404`.
2. Include distinct screens and states within a route, such as tabs without URLs, modal steps, validation errors, empty lists, and confirmations. Use a URL or fixture when available. Use `click` when the state needs an interaction. Choose a `waitFor` condition that distinguishes the intended state from loading or a previous state.
3. For signed-in screens, use an existing Playwright session or have the user sign in with `npx playwright codegen --save-storage="<session-file>" <url>`. Choose an absolute path in a private temporary directory outside the project and set that path as `storageState` in the plan. Use a separate session and plan for each relevant role.
4. Use the project's breakpoints when they differ from the defaults of 390, 768, and 1440 px wide. Add sizes around breakpoints where the layout changes.

## Capture

Start discovery against the running app from its project directory. Find `scripts/sheet.mts` beside this skill's `SKILL.md` and use its absolute path. Use the app's Playwright installation or set `PW_DIR` as described in the [runner setup](references/execution.md).

```bash
node "/absolute/path/to/nelcota-screen-sheet/scripts/sheet.mts" http://localhost:3000 - "/absolute/path/to/temporary/screens"
```

The runner scans the current directory for project routes by default. When running from a different directory, including the root of a monorepo that contains the app, add `--project-root "/absolute/path/to/app"` and point it to the directory with the app's `package.json`.

Use a [plan with `"discover": true`](references/execution.md) to combine discovery with explicit screens, session settings, and custom viewports.

`--allow-actions` lets the script click. Use a selector that matches exactly one element and run actions on a local or test environment. States with `click` are skipped without the flag. Use `--require-coverage` when missing captures or unresolved route patterns must fail the run.

Discovery requests every same-origin link it finds with GET and the plan's session, even without `--allow-actions`. It skips sign-out and destructive-looking URLs and lists them under `discovery.skipped`, but a link whose handler changes data, or one that redirects to sign-out, still runs. Discover against a local or test environment with a disposable session. Add a skipped URL to the plan as an explicit screen when it is a page to capture. Raise `navigationTimeout` when a development server compiles routes on first load.

Write output to a temporary or ignored folder. The screenshots can show user data and should not be committed.

## Review

The JSON report flags horizontal overflow, unexpected HTTP status, and browser errors. Read `coverage.json` for the requested, captured, and missing screen/viewport pairs, their discovery origins, and any limits or unresolved patterns.

Then open each `sheet-N.png` and read it row by row. Compare each screen with its siblings and each size with the others:

- **Consistency:** the same element (logo, heading, primary button, footer link) sits in the same place and alignment on every screen of a group.
- **Breakpoints:** the middle size uses its width. A tablet layout that is a stretched phone layout, or a desktop layout squeezed into a narrow column, is a finding.
- **Content:** nothing clipped, overlapping, truncated without a way to read it, or wrapped into a single orphaned word.
- **States:** error and empty states keep the layout in place and match the rest of the screen.
- **Leftovers:** development overlays, placeholder text and default framework pages.

Open the single screenshot when a detail is too small to judge on the sheet.

## Report

Send the sheet images to the user, then list findings in severity order with the screen, viewport, issue, and likely cause at `file:line` when available. Reconcile captured URLs and states with the route inventory before calling the review complete. Report discovery warnings, reached limits, and uncaptured routes or states with their reasons. After a requested fix, capture again with the same plan into a new output folder and compare the new sheets with the earlier ones.
