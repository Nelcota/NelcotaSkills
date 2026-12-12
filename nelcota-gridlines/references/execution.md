# Run the Gridlines Audit

`scripts/audit.mts` runs directly on Node.js 26. It opens a URL in Chromium through Playwright and saves a 2× PNG and a JSON report. Use the project's Playwright installation or install it in a temporary directory.

Run these examples from the installed skill folder. To reuse Playwright and Chromium, skip the first three commands and set `$env:PW_DIR` in PowerShell or `pw_dir` in Bash to the project directory containing `node_modules/playwright`. Use a fresh output folder for each run.

## PowerShell

```powershell
$env:PW_DIR = Join-Path ([IO.Path]::GetTempPath()) 'nelcota-gridlines-pw'
npm.cmd install --prefix $env:PW_DIR playwright@1.65.2
node (Join-Path $env:PW_DIR 'node_modules/playwright/cli.js') install chromium

$gallery = [Uri]::new((Resolve-Path './examples/card-gallery.html').Path).AbsoluteUri
$env:SPACING = '[{"selector":".gallery","row":20},{"selector":".cards","column":20}]'
node ./scripts/audit.mts $gallery .gridlines 1440 --evidence
Remove-Item Env:SPACING
```

## Bash

```bash
pw_dir="$(mktemp -d)"
npm install --prefix "$pw_dir" playwright@1.65.2
node "$pw_dir/node_modules/playwright/cli.js" install chromium

gallery="$(node --input-type=module -e 'import { pathToFileURL } from "node:url"; console.log(pathToFileURL(process.argv[1]).href)' ./examples/card-gallery.html)"
PW_DIR="$pw_dir" SPACING='[{"selector":".gallery","row":20},{"selector":".cards","column":20}]' \
  node ./scripts/audit.mts "$gallery" .gridlines 1440 --evidence
```

At desktop width, the sample gallery has a 32 px gap between groups with an expected value of 20 px. The second group has a single row there, so the `.cards` rule checks only columns. At 390 px the cards stack, so use `row: 10` for both selectors and omit `column`. Deviations appear in magenta in the screenshot and in `spacing.gaps` in the JSON. To check alignment alone, open [`examples/sidebar.html`](../examples/sidebar.html) and run without `SPACING`.

## Scope and coverage

For general discovery, live guides, token-based rules, HTML reports and breakpoint sweeps, see [automatic layout audits](discovery.md).

With no rules, Gridlines discovers containers for inferred alignment. Outside automatic mode, a nonempty `spacing`, `padding`, `repeat` or `alignment` list limits the audit to the requested checks. To include inferred guides, set `containers` in the plan or `CONTAINERS` for a single viewport. For example, use `"containers": ".toolbar"` alongside a spacing rule for `.cards` to check toolbar alignment and card gaps independently.

Spacing follows slots and descendants promoted through `display: contents`. It skips fixed, absolute, hidden, and fully clipped children. A card spanning multiple columns can have a different nearest neighbor in each column, including across an empty grid cell. Verify intentional empty space against the design before changing the gap.

Scroll a carousel and repeat the check to see other pairs. Items below the viewport can still participate. The `row` axis follows the block direction and `column` follows the inline direction. The JSON reports the corresponding `physicalAxis` as `x` or `y`. Gaps run between border boxes, so margins and unused track space contribute to the measurement. The tolerance uses unrounded coordinates and the terminal rounds values for display.

The terminal reports alignment rows, gaps, explicit reference checks, and deviations.

| Code | Meaning |
|---|---|
| `0` | The audit measured the page. Without `--strict`, deviations and diagnostics still exit with `0`. |
| `1` | A viewport had no measurements, or `--strict` found deviations or diagnostics. The JSON and PNG are still written. |
| `2` | Invalid arguments, widths, environment values, plans, prep modules, rules, or selectors, or Playwright or Chromium could not be loaded. Nothing is captured or written. |
| `3` | The page failed to load, the prep module threw, the page could not be measured or captured, or an output file could not be written. The message names the step. |

On code `3`, a single-viewport run writes nothing when loading, preparation, measurement, or capture fails. A plan stops at the failure and keeps earlier files. Check `gridlines.json` for the failed viewport and error message.

Read `*-coverage.json` per viewport. Compare matched and measured counts, then inspect skipped targets and diagnostics. Explicit selectors with partial measurements can fail `--strict`.

| Reason | Next check |
|---|---|
| `clipped` | Scroll the target into its ancestor's visible area. These exclusions are informational when the selector still has measurements. |
| `hidden-or-boxless` | Check visibility, dimensions, and clipping. A parent with `content-visibility: hidden` retains its own box while hiding its descendants. For `display: contents`, select a rendered child. |
| `below-discovery-size` | Use an explicit selector for a compact component. Automatic size and visibility exclusions are informational. |
| `no-measurable-pairs` | Confirm that the requested axis has neighbors at this width. Check the parent and scroll position. |
| `conflicting-expectations` | Reconcile the two targets for the same container and axis. The runner skips that axis and continues with the others. |

The probe checks `overflow`, `overflow-clip-margin`, `clip`, and `clip-path: inset()`. Clipping that reduces either dimension to 1 px or less can hide a target. A 1 px divider that survives intact remains measurable. Root overflow and body overflow propagated to the viewport allow measurements below the fold. Popovers, modal dialogs, and fullscreen elements escape ancestor clips.

Selectors run in the document and each open shadow root. CSS relationships stay within each tree. Audit iframe documents and closed shadow roots separately.

Pass a URL, converting local files as shown above. Keep Windows output paths short. Inline URLs and non-file targets use a bounded label and stable URL hash in artifact names. Short local fixture filenames retain their readable names.

## Reading the guides

Red guides mark leading content, labels, boxes, and icon centers. Blue marks trailing edges, amber marks trailing control centers, magenta marks gap deviations, and teal marks explicit references. At a deviation, short solid ticks mark the measured position in pink and the expected position in teal.

The direction comes from the container's computed `direction`. In an RTL container with `writing-mode: horizontal-tb`, the leading guides start from the right edge and the trailing guides from the left edge. Vertical writing modes are measured with physical left and right edges and reported as `ltr`. A row whose items all run opposite to their container, such as a `dir="rtl"` row in an LTR menu, adds a `CONTAINERS` diagnostic with the row positions. Measure that row through its own container.

Guides are drawn at the viewport positions of the call and attached to the root element after `body`, so the children of `body`, dialogs, and popovers do not change. A page style that depends on the root element's last child can still react. The guide layers override the page's styles for `div`, `[popover]`, `:popover-open`, and `::backdrop`:

- With nothing in the top layer, the page guides go in the top layer, so transforms on `html` or `body` do not move them.
- While a modal or popover is open, the page guides stay below it. They are drawn outside the top layer and compensate for a translated or scaled `html`. A rotated `html` element can still move them.
- The guides for an open modal or popover are drawn in the top layer above it. Where another open overlay paints above that one, its guides are cut out.

## Explicit alignment references

Use a reference when the project defines the line another element should follow. For example, compare the rendered left border box edge of the toolbar content with the left edge of the panel below it.

```json
{
  "alignment": [{ "selector": "#toolbar-content", "reference": "#results-panel", "edge": "left" }],
  "viewports": { "phone": { "width": 390 }, "desktop": { "width": 1440 } }
}
```

Pass the same rules as `ALIGNMENT` JSON in single-viewport CLI mode or as the `alignment` option to `window.__gridlines()`. The target selector can match multiple visible elements. The reference selector must match exactly one element, and that element must be visible. A selector that also matches a hidden element is rejected. Supported edges are `left`, `right`, `top`, `bottom`, `center-x`, and `center-y`. The probe compares that edge or center on both elements in viewport CSS pixels and flags differences over 1 px. Select an inner wrapper when the intended line is the start of padded content.

Add `containers` when you also want inferred guides. In a responsive plan, a viewport can override its inherited references or use `"alignment": []` to disable them.

## Annotated crops

Add `--evidence` to a single-viewport or plan run. Each viewport gets a `*-findings.json` index and a PNG crop for each finding visible in its screenshot. Pink and teal arrows point to the measured and expected positions. The signed difference is measured minus expected. For a leading inset in RTL, a positive difference means farther from the right edge. For a gap, it means extra space. Plan manifests link to the crops from the associated deviations.

The crops use the captured viewport. Findings outside it appear in the index with `outside-capture`. Use a prep module to scroll the relevant region into view if you need a crop there.

## Responsive plans and comparison

Save a plan with named viewports. Unknown keys in the plan, viewport settings, or measurement rules cause an input error. Names use lowercase letters, digits, `-`, and `_`. Each viewport needs an integer width from 200 to 4000, can set an integer height in the same range instead of the default 900, and can override the top-level `auto`, `optical`, `containers`, `spacing`, `padding`, `repeat` and `alignment` options. Plan mode ignores the `CONTAINERS`, `SPACING`, `PADDING`, `REPEAT` and `ALIGNMENT` environment variables and warns when they are set.

```json
{
  "viewports": {
    "phone": {
      "width": 390,
      "height": 844,
      "spacing": [{"selector": ".gallery", "row": 10}, {"selector": ".cards", "row": 10}]
    },
    "desktop": {
      "width": 1440,
      "spacing": [{"selector": ".gallery", "row": 20}, {"selector": ".cards", "column": 20}]
    }
  }
}
```

```bash
node ./scripts/audit.mts http://localhost:3000 before --plan plan.json --evidence
# Apply the intended change, then repeat the same plan.
node ./scripts/audit.mts http://localhost:3000 after --plan plan.json --evidence
node ./scripts/compare.mts before/gridlines.json after/gridlines.json
```

`--plan` needs a file path. An empty value exits with code `2`. Use separate output folders for each run. Plan mode writes `gridlines.json` plus a screenshot, detailed report, and coverage per viewport. Add `--prep <module>` to prepare the same state in each viewport. Compare equivalent plans and content at matching viewport names and dimensions. Stable IDs help the comparison recognize repeated elements. Without IDs it uses element types and available labels or text, so identical items can be ambiguous.

The comparison confirms a resolution when the same elements are measured against the same reference and fall within 1 px. Inferred guides also record the identities of supporting elements. A different supporting set is a changed reference even when the coordinate is unchanged. Look under `unverified` for missing measurements, ambiguous matches, and inferred references missing from older reports. Version 1 manifests only record deviations, and earlier version 2 manifests lack support identities for inferred guides. Capture the baseline again with the current script to verify those corrections.

For carousels, keep the same scroll position and use stable IDs. Repeated labels on clipped siblings can make a visible pair ambiguous. Changing the expected gap or its physical axis produces `reference-changed` even if both runs passed individually. Rerun the baseline with the same spacing rule to verify the result.

Start with the JSON summary, then inspect the affected viewport.

| Field | Contents |
|---|---|
| `summary` | Counts of compared viewports and deviations by outcome. `improved` and `worsened` are subsets of `persistent`. Check `complete` before drawing conclusions. |
| `comparisons` | One entry per viewport compared, with `added`, `resolved`, `persistent`, and `unverified` deviations. |
| `added` | Checks within tolerance in the baseline that now deviate against the same reference. |
| `resolved` | Baseline deviations whose remeasured value is within 1 px of the same reference. |
| `persistent` | Deviations in both runs. The `trend` is `improved` or `worsened` when the absolute error shrinks or grows by more than 1 CSS px before rounding. Otherwise it is `stable`. |
| `unverified` | Checks that cannot be compared reliably. For `no-baseline` the check was absent before. For `not-remeasured` it was absent after. Check selectors, state, IDs, and expected values. |
| `missingChecks` | Locations of previously passing checks that disappeared. These also make the comparison incomplete. |
| `incomplete` | Viewports with a diagnostic in either run, with both diagnostic lists. They are not compared. |
| `unmeasured` | Viewports with no measurements in either run. They are not compared. |
| `missingInBefore`, `missingInAfter` | Viewports present in only one manifest, matched by name, width, and height. |
| `failed` | Runs whose manifest has an `error`, with `run` (`before` or `after`), the failed `viewport`, and the `message`. Viewports that run did not reach appear under `missingInBefore` or `missingInAfter`. |

A viewport qualifies for comparison when both manifests include it, both runs measured it, and neither run reported a diagnostic. The comparison exits with `0` by default and `2` for invalid input. Append `--fail-on-regression` to the comparison command to exit with `1` for added or worsened deviations or an incomplete comparison. Failed runs, missing or skipped viewports, version 1 manifests, and unverified deviations make `summary.complete` false. Use the audit's `--strict` instead when every remaining deviation should fail the check.

## Options

| Option | Purpose |
|---|---|
| `PW_DIR` | Directory containing `node_modules/playwright`. Defaults to the current directory. |
| `CHROMIUM_PATH` | Path to an existing Chromium executable. |
| `CONTAINERS` | CSS selectors for alignment analysis in single runs and sweeps. |
| `ALIGNMENT` | JSON array of explicit rules with `selector`, `reference`, and `edge`. |
| `SPACING` | JSON array of rules with `selector` and at least one axis, `row` or `column`. |
| `PADDING` | JSON array of rules with `selector` and one or more sides. See [tokens and padding](discovery.md#targeted-rules). |
| `REPEAT` | JSON array of rules with `selector` and optional descendant `part`. |
| `SCHEME` | `light` or `dark` to emulate a color scheme preference. |
| `SETTLE_MS` | Milliseconds to wait after `DOMContentLoaded`, before the prep module runs. The runner does not wait for the `load` event. Defaults to 3000. |
| `TAG` | Suffix to distinguish screenshots, such as `before` or `after`. |

The width defaults to 1440 and must be a plain decimal integer from 200 to 4000, such as `390`. Values like `1e3`, `0390`, or `390px` exit with code `2`. Pass an optional `prep.mts` file after the width to open a specific state before measuring. It default-exports an `async (page) => { … }` function that waits for the desired state. Keep local audit screenshots and reports out of version control.

For browser console use, run `node ./scripts/probe.mts` and paste the emitted JavaScript into the page. Call `window.__gridlines()` for guides and measurement rows or `window.__gridlinesAudit({ draw: false })` for rows, coverage, and diagnostics. The guides keep the viewport positions from the call, so call the function again after scrolling or resizing.
