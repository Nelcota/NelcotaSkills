# Run the Color Audit in Chromium

The runner uses Node.js 26 and Playwright Chromium. Run it from the root of the audited project and pass the script's absolute path, which is in the `scripts` directory next to `SKILL.md`. It loads Playwright from the current directory. If Playwright is installed elsewhere, set `PW_DIR` to the directory that contains `node_modules/playwright`. Set `CHROMIUM_PATH` to use an existing Chromium executable.

Run these PowerShell commands from the installed skill folder with Playwright available through `PW_DIR` or a parent directory.

```powershell
$skill = (Get-Location).Path
$audit = Join-Path $skill 'scripts/audit.mts'
$page = [Uri]::new((Join-Path $skill 'examples/settings.html')).AbsoluteUri
$plan = Join-Path $skill 'examples/settings.json'
$output = Join-Path ([IO.Path]::GetTempPath()) ('nelcota-color-' + [Guid]::NewGuid())
node $audit $page $plan (Join-Path $output 'correct')
node $audit "${page}?variant=broken" $plan (Join-Path $output 'broken')
```

The [example](../examples/settings.html) passes in its light and dark themes. The broken variant lowers the muted text, the placeholder, the field border, the close icon, and the hover color, and it removes the focus outline from **Save changes**. Its dark theme keeps one low-contrast paragraph.

In any shell, the command takes an HTTP, HTTPS, or `file:` URL, a plan path or `-`, and an output folder:

```bash
node "/path/to/nelcota-color-audit/scripts/audit.mts" http://localhost:3000/settings - ./color-audit
```

## Plan

All fields are optional. `-` uses the defaults. An unknown key, such as a misspelled field, is an invalid plan.

- `scope` is a CSS selector, `body` by default. Only content inside a matching element is measured. `ignore` lists selectors to exclude, such as logos, decorative text, or a third-party widget.
- `level` is `"AA"` by default or `"AAA"`.
- `themes` lists up to 6 themes. Each has a `name`, an optional `colorScheme` of `"light"` (default) or `"dark"` that emulates `prefers-color-scheme`, an optional `htmlClass`, one class name added to `<html>`, and optional `htmlAttributes` such as `{"data-theme": "dark"}`. Screenshot names start with the theme name, so two names that differ only in case or in characters other than letters, digits, `.`, `_`, and `-`, such as `a/b` and `a-b`, are rejected. Each theme loads the page in a new browser context, so a theme read from the system preference at startup applies.
- `viewport` defaults to `{"width": 1280, "height": 800}`. Run separate audits for other widths.
- `maxScreens` defaults to 6. The runner scrolls the window by one screen, minus 64px of overlap, until it reaches the end or this limit. Text that a screen edge cuts off on both screens is then measured from positions halfway between screens; text taller than about half a screen that crosses an edge can still end up in `notReached`.
- `states` lists targets with a unique `selector`, Playwright syntax included, and their `states`: any of `"hover"`, `"focus-visible"`, and `"active"`. A target outside `scope` or in `ignore` still gets its focus indicator measured, but its `hover` and `active` checks are `unmeasured`, since only text in scope is measured. A planned `hover` or `active` target with no text, field, or icon inside is `unmeasured` too.
- `autoStates`, true by default, adds `focus-visible` and `hover` checks for focusable controls in scope. Explicit selectors and automatic discovery share one check per element and state. Requesting only `active` keeps automatic hover and focus checks. An unresolved selector produces one unmeasured result per requested state. Controls with the same tag, classes, role, and colors count as one style, and only the first is measured. `coverage.stateTargets` reports how many controls each one represents. A discovered control with nothing to measure on hover, such as a checkbox, a range input, or an image link, adds no `hover` check. `maxAutoStates` defaults to 24.
- `waitFor` is a selector to wait for after loading. `settleMs` defaults to 300 ms, and `timeoutMs` to 5000 ms.

## How it measures

The runner disables transitions and reads computed styles for each screen or state. It hides text fills, strokes, shadows and decorations while preserving `color`, so backgrounds, borders and icons painted with `currentColor` stay visible. It captures the viewport at a device scale of 1 and samples the pixels under each text box. A second capture hides the icons for their own measurement.

The runner paints text over each sampled pixel with the text's alpha and its ancestors' opacity. It accounts for opacity already present in the captured background. For example, white text in `<div style="opacity: 0.6; background: #000">` is measured as white over the captured `#666`. When that background is a gradient, an image, or a translucent color, the result is approximate. The reported text `ratio` is the 5th percentile across those pixels, `typical` is the median, and both are truncated to two decimals. Comparisons use the unrounded value.

- `text` groups the text nodes of one element. Visually hidden text, such as an `sr-only` label, is skipped. Text with a transparent fill and a `-webkit-text-stroke` is measured by its stroke color. Text painted with `background-clip: text` is `unmeasured`.
- `value` and `placeholder` measure the content box of inputs, text areas, and selects. The computed font size and weight of `::placeholder` determine its text threshold. Its fill color and opacity determine its paint.
- `boundary` compares the borders, outer shadow rings and field fill with the most common color in a 2px strip just outside the control and keeps the strongest cue. The runner samples faded solid borders along the middle of each side. For other borders and rings it estimates the painted color using the control's opacity and that of its ancestors.
- `icon` measures the fills and strokes of an SVG in a button or link with no visible text against the pixels behind its hidden shapes. Only the stroke paints an SVG `<line>`. Each paint includes opacity from its shape and ancestors. An icon with only gradient or pattern paints is `unmeasured`.
- `focus-indicator` calls `focus()` and confirms `:focus-visible`. It compares the outline and individual shadow layers with the unfocused state, then measures new or changed indicators against adjacent pixels. Unchanged rings are excluded even when another layer moves them in the shadow list. An inset outline is measured against pixels just inside it. If no measurable indicator appears, the runner compares the fill and borders with the unfocused state. Disabled controls that cannot take focus are `exempt`. Include focusable `aria-disabled` controls explicitly in `states` because automatic discovery skips them.
- `hover` moves the mouse to the center of the element. `active` uses the DevTools protocol to force `:active` without pressing the mouse, so no click handlers run.

## Report

The runner saves `color-audit.json` in the output folder and prints a summary with the checks that failed, need review, or were not measured. Each check has an `index`, `theme`, `context` (`page` or a state), `kind`, `selector`, `label`, `status`, `ratio`, `required`, `foreground` and `background` in hex, and for text, `large`, `fontSize`, and `fontWeight`. The `label` of a form field, its `value` check included, is its accessible name, such as its `<label>` or `aria-label`, never the value it holds, so passwords and personal data stay out of the report. Failed and review checks link to an `evidence` PNG: a full screen with numbered outlines for the page pass, or a crop around the element for a state.

`coverage.screens` counts screens per theme. `coverage.scopeGaps` identifies each theme with a missing scope (`scope-not-found`) or no completed checks in scope (`no-checks`). Either condition fails `--strict`. An in-scope focus check counts even for a control with no text. Targets marked `inScope: false` in `coverage.stateTargets` and checks marked `unmeasured` cannot satisfy coverage.

`coverage.notReached` lists items that were off screen when scrolling stopped (`offscreen`) or covered by another element at the center of the sampled area (`covered`). The report keeps the first 30 entries and the printed summary the first 10. `coverage.notReachedCount` gives the full number. Use separate output folders when comparing two runs.
