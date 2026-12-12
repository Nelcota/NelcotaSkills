---
name: nelcota-screen-sheet
description: Discover web app routes and capture responsive contact sheets. Use for screen inventories, visual regressions, horizontal overflow, or missing states across phone, tablet, and desktop.
---

# Nelcota Screen Sheet

## Choose coverage before capture

- For **specific screens**, list `screens` in a [plan](references/execution.md#plan) and leave discovery off. Include distinct states such as tabs, validation errors, and dialog steps. Prefer fixture URLs. For interactions, use a unique `click` target and a `waitFor` condition that distinguishes the intended state from loading or earlier content. Use `expectStatus` for intentional error pages and `expectPath` for expected redirects.
- For **route inventories**, pass `-` or combine planned states with `"discover": true`. Reconcile links, sitemap, [source and build routes](references/execution.md#routes-from-project-files), and dynamic instances with the app inventory. Set `basePath` for a mounted application when necessary.
- For **signed-in screens**, use a separate disposable test session per relevant role. Reuse an authorized session or have the user sign in with `npx playwright codegen --save-storage="<session-file>" <url>` when necessary. Point `storageState` to that private file outside the project. Keep session data and screenshots out of version control.
- Start with 390, 768, and 1440 px widths or the project's breakpoints. Include both sides of any layout transition under review.

Discovery follows same-origin links with session credentials even without `--allow-actions`. Filters skip some sign-out and destructive URLs, but GET handlers and redirects can still change state. Use local or test environments for discovery and clicks. Inspect skipped URLs before adding them explicitly.

## Capture

Run [sheet.mts](scripts/sheet.mts) by absolute path from the app's Playwright project with Node 26 and Chromium. See [setup and examples](references/execution.md) for `PW_DIR`. Use a new private output folder because a rerun replaces files.

```sh
node "/path/to/nelcota-screen-sheet/scripts/sheet.mts" http://localhost:3000 - "/path/to/temporary/screens" --require-coverage
```

Use `--project-root` to point source discovery at an app package in a monorepo. Click steps are skipped without `--allow-actions`. Increase `navigationTimeout` for slow first builds.

## Review and report

Read stdout and `coverage.json` before rating coverage. Check final URLs and HTTP statuses. A screenshot of an unexpected destination leaves the requested screen missing. Report skipped states, unresolved or ambiguous patterns, discovery limits, warnings, and browser errors. With `--require-coverage`, incomplete coverage also returns exit 1.

Open each `sheet-N.png` and compare the same screen across widths, then comparable screens within each width. Inspect individual captures for clipping, overflow, overlap, misplaced controls, loading placeholders, and development overlays. Confirm that apparent differences affect the intended layout or usability before reporting a defect.

Provide the sheets and prioritize findings by impact. Include screen, state, viewport, evidence, and source location when established. After requested fixes, recapture with the same plan and compare matching states.
