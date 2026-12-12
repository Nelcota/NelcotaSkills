# Run the Gridlines Audit

`scripts/audit.mts` runs directly on Node.js 26. It opens a URL in Chromium through Playwright and saves a 2× PNG and a JSON report. Use the project's Playwright installation or install it in a temporary directory.

Run the commands below from the NelcotaSkills root. For a personal installation, run them from the skill directory that contains `SKILL.md` and drop the `./nelcota-gridlines/` prefix from every path. For example, `./nelcota-gridlines/scripts/audit.mts` becomes `./scripts/audit.mts`.

## PowerShell

```powershell
$env:PW_DIR = Join-Path ([IO.Path]::GetTempPath()) 'nelcota-gridlines-pw'
npm.cmd install --prefix $env:PW_DIR playwright@1.65.2
node (Join-Path $env:PW_DIR 'node_modules/playwright/cli.js') install chromium

$gallery = [Uri]::new((Resolve-Path './nelcota-gridlines/examples/card-gallery.html').Path).AbsoluteUri
$env:SPACING = '[{"selector":".gallery","row":20},{"selector":".cards","column":20}]'
node ./nelcota-gridlines/scripts/audit.mts $gallery .gridlines 1440
Remove-Item Env:SPACING
```

## Bash

```bash
pw_dir="$(mktemp -d)"
npm install --prefix "$pw_dir" playwright@1.65.2
node "$pw_dir/node_modules/playwright/cli.js" install chromium

gallery="$(node --input-type=module -e 'import { pathToFileURL } from "node:url"; console.log(pathToFileURL(process.argv[1]).href)' ./nelcota-gridlines/examples/card-gallery.html)"
PW_DIR="$pw_dir" SPACING='[{"selector":".gallery","row":20},{"selector":".cards","column":20}]' \
  node ./nelcota-gridlines/scripts/audit.mts "$gallery" .gridlines 1440
```

At desktop width, the sample gallery has a 32 px gap between groups with an expected value of 20 px. The second group has a single row there, so the `.cards` rule checks only columns. At 390 px the cards stack, so use `row: 10` for both selectors and omit `column`. Deviations appear in magenta in the screenshot and in `spacing.gaps` in the JSON. To check alignment alone, open [`examples/sidebar.html`](../examples/sidebar.html) and run without `SPACING`.

Spacing rules measure neighboring layout items, including slots and descendants promoted through `display: contents`. The requested `row` axis follows the block direction and `column` follows the inline direction. The JSON reports the corresponding `physicalAxis`, which is `x` or `y`. Gaps run between border boxes, so an item that does not stretch to its grid or flex track adds the unused track space to the measured gap. The tolerance uses unrounded coordinates and the terminal rounds values for display.

The terminal reports alignment rows, gaps, explicit reference checks when configured, and deviations. The exit codes are:

| Code | Meaning |
|---|---|
| `0` | The audit measured the page. Without `--strict`, deviations and diagnostics still exit with `0`. |
| `1` | A viewport had no measurements, or `--strict` found deviations or diagnostics. The JSON and PNG are still written. |
| `2` | Invalid arguments, widths, environment values, plans, prep modules, rules, or selectors, or Playwright or Chromium could not be loaded. Nothing is captured or written. |
| `3` | The page failed to load, the prep module threw, the page could not be measured or captured, or an output file could not be written. The message names the step. |

On code `3`, a single-viewport run writes nothing when the page fails to load, the prep module throws, or the page cannot be measured or captured. A plan run keeps the files of the viewports measured before the failure, stops there, and writes `gridlines.json` with an `error` field that names the viewport and message. Use `--strict` in CI to also fail on deviations, selector diagnostics, a partially measured explicit selector, conflicting spacing expectations, or a requested axis with no measurable pairs. When rules disagree for the same container and axis, the runner records both expectations and skips that axis. The remaining rules and axes still run.

Each viewport has a `*-coverage.json` file with matched and measured counts, skipped targets and reasons, and diagnostics. Text, icons, and selected elements count as hidden when no more than 1 px of them is left in either direction after `overflow` (extended by any `overflow-clip-margin`), `clip`, and `clip-path: inset()`, as with visually hidden labels and content collapsed to zero height. The probe judges this from rendering, not class names. A target that a rendered ancestor's `overflow` cuts away entirely, such as a carousel item scrolled out of view, is skipped with the reason `clipped` instead of `hidden-or-boxless`. Clipped targets are not a partial measurement, so they produce no diagnostic and do not fail `--strict`, unless the selector measured nothing. Scroll them into view to measure them. The overflow of the root element, and of the body when the root's overflow is `visible`, belongs to the viewport and clips nothing, so content below the first viewport is still measured. Popovers, modal dialogs, and fullscreen elements escape the clips of their ancestors. Automatic discovery also records candidates excluded by visibility or the discovery size threshold. Those automatic exclusions are informational. Configure explicit selectors when coverage of specific targets matters. Selectors are queried in the document and in each open shadow root. A selector's CSS relationships stay within its tree. Audit iframe documents and closed shadow roots separately.

Pass the page as a URL. Convert a local file with `pathToFileURL` as shown above, not as a Windows path. Use a short output-directory path on Windows. Inline URLs and non-file targets use a bounded label and stable URL hash in artifact names. Short local fixture filenames retain their readable names. Use separate folders for different runs.

Red guides mark leading content, labels, boxes, and icon centers. Blue marks trailing edges, amber marks trailing control centers, magenta marks gap deviations, and teal marks explicit references.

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

Add `--evidence` to a single-viewport or plan run. Each viewport gets a `*-findings.json` index and a PNG crop for each finding visible in its screenshot. The crop names the elements or check, shows measured and expected values, and gives the viewport dimensions. Pink marks the measured position and teal marks the expected position where they appear in the crop. Plan manifests link to the crops from the associated deviations.

The crops use the captured viewport. Findings outside it appear in the index with `outside-capture`. Use a prep module to scroll the relevant region into view if you need a crop there.

## Responsive plans and comparison

Save a plan with named viewports. Names use lowercase letters, digits, `-`, and `_`. Each viewport needs an integer width from 200 to 4000, can set an integer height in the same range instead of the default 900, and can supply its own `containers`, `spacing`, and `alignment`. Top-level `containers`, `spacing`, and `alignment` apply when a viewport omits them. Plan mode ignores the `CONTAINERS`, `SPACING`, and `ALIGNMENT` environment variables and warns when they are set.

```json
{
  "containers": ".gallery, .cards",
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
node ./nelcota-gridlines/scripts/audit.mts http://localhost:3000 before --plan plan.json
node ./nelcota-gridlines/scripts/audit.mts http://localhost:3000 after --plan plan.json
node ./nelcota-gridlines/scripts/compare.mts before/gridlines.json after/gridlines.json
```

`--plan` needs a file path. An empty value exits with code `2`. Use separate output folders for each run. Plan mode writes `gridlines.json` plus a screenshot, detailed report, and coverage per viewport. Add `--prep <module>` to prepare the same state in each viewport. Compare equivalent plans and content at matching viewport names and dimensions. Stable IDs help the comparison recognize repeated elements. Without IDs it uses element types and available labels or text, so identical items can be ambiguous.

The comparison confirms a resolution when the same elements are measured against the same reference and fall within 1 px. Inferred guides also record the identities of supporting elements. A different supporting set is a changed reference even when the coordinate is unchanged. Look under `unverified` for missing measurements, ambiguous matches, and inferred references missing from older reports. Version 1 manifests only record deviations, and earlier version 2 manifests lack support identities for inferred guides. Capture the baseline again with the current script to verify those corrections.

`compare.mts` prints JSON with these fields:

| Field | Contents |
|---|---|
| `comparisons` | One entry per viewport compared, with `added`, `resolved`, `persistent`, and `unverified` deviations. |
| `added` | Deviations in the new run that the baseline did not have. |
| `resolved` | Baseline deviations whose remeasured value is within 1 px of the same reference. |
| `persistent` | Deviations present in both runs. |
| `unverified` | Deviations that cannot be confirmed either way, with a `reason`. |
| `incomplete` | Viewports with a diagnostic in either run, with both diagnostic lists. They are not compared. |
| `unmeasured` | Viewports with no measurements in either run. They are not compared. |
| `missingInBefore`, `missingInAfter` | Viewports present in only one manifest, matched by name, width, and height. |
| `failed` | Runs whose manifest has an `error`, with `run` (`before` or `after`), the failed `viewport`, and the `message`. Viewports that run did not reach appear under `missingInBefore` or `missingInAfter`. |

A viewport is compared only when it appears in both manifests, both runs measured it, and neither run reported a diagnostic. Empty `comparisons` therefore does not mean that nothing changed. The command exits with `0` after a successful comparison and `2` when a manifest is invalid.

## Options

| Option | Purpose |
|---|---|
| `PW_DIR` | Directory containing `node_modules/playwright`. Defaults to the current directory. |
| `CHROMIUM_PATH` | Path to an existing Chromium executable. |
| `CONTAINERS` | CSS selectors for alignment analysis. Single-viewport runs only. |
| `ALIGNMENT` | JSON array of explicit rules with `selector`, `reference`, and `edge`. Single-viewport runs only. |
| `SPACING` | JSON array of rules with `selector` and at least one axis, `row` or `column`. Single-viewport runs only. |
| `SCHEME` | `light` or `dark` to emulate a color scheme preference. |
| `SETTLE_MS` | Milliseconds to wait after `DOMContentLoaded`, before the prep module runs. The runner does not wait for the `load` event. Defaults to 3000. |
| `TAG` | Suffix to distinguish screenshots, such as `before` or `after`. |

The width defaults to 1440 and must be a plain decimal integer from 200 to 4000, such as `390`. Values like `1e3`, `0390`, or `390px` exit with code `2`. Pass an optional `prep.mts` file after the width to open a specific state before measuring. It default-exports an `async (page) => { … }` function that waits for the desired state. Keep local audit screenshots and reports out of version control.

For browser console use, run `node ./nelcota-gridlines/scripts/probe.mts` and paste the emitted JavaScript into the page. Call `window.__gridlines()` for guides and measurement rows or `window.__gridlinesAudit({ draw: false })` for rows, coverage, and diagnostics. The guides keep the viewport positions from the call, so call the function again after scrolling or resizing.
