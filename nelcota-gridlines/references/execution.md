# Run the Gridlines Audit

`scripts/audit.mts` runs directly on Node.js 26. It opens a URL in Chromium through Playwright and saves a 2× PNG and a JSON report. Use the project's Playwright installation or install it in a temporary directory.

Run the commands below from the NelcotaSkills root. For a personal installation, use the skill directory that contains `SKILL.md`.

## PowerShell

```powershell
$env:PW_DIR = Join-Path ([IO.Path]::GetTempPath()) 'nelcota-gridlines-pw'
npm.cmd install --prefix $env:PW_DIR playwright
node (Join-Path $env:PW_DIR 'node_modules/playwright/cli.js') install chromium

$gallery = [Uri]::new((Resolve-Path './nelcota-gridlines/examples/card-gallery.html').Path).AbsoluteUri
$env:SPACING = '[{"selector":".gallery","row":20},{"selector":".cards","row":20,"column":20}]'
node ./nelcota-gridlines/scripts/audit.mts $gallery .gridlines 1440
Remove-Item Env:SPACING
```

## Bash

```bash
pw_dir="$(mktemp -d)"
npm install --prefix "$pw_dir" playwright
node "$pw_dir/node_modules/playwright/cli.js" install chromium

gallery="$(node --input-type=module -e 'import { pathToFileURL } from "node:url"; console.log(pathToFileURL(process.argv[1]).href)' ./nelcota-gridlines/examples/card-gallery.html)"
PW_DIR="$pw_dir" SPACING='[{"selector":".gallery","row":20},{"selector":".cards","row":20,"column":20}]' \
  node ./nelcota-gridlines/scripts/audit.mts "$gallery" .gridlines 1440
```

At desktop width, the sample gallery has a 32 px gap between groups with an expected value of 20 px. At 390 px, set `row: 10` for both selectors. Deviations appear in magenta in the screenshot and in `spacing.gaps` in the JSON. To check alignment alone, open [`examples/sidebar.html`](../examples/sidebar.html) and run without `SPACING`.

Spacing rules measure neighboring layout items, including slots and descendants promoted through `display: contents`. The requested `row` axis follows the block direction and `column` follows the inline direction. The JSON reports the corresponding `physicalAxis`, which is `x` or `y`. The tolerance uses unrounded coordinates and the terminal rounds values for display.

The terminal reports alignment rows, gaps, explicit reference checks when configured, and deviations. An audit with no measurements exits with code `1` and still writes the JSON and PNG. Use `--strict` in CI to also fail on deviations, selector diagnostics, a partially measured explicit selector, conflicting spacing expectations, or a requested axis with no measurable pairs. When rules disagree for the same container and axis, the runner records both expectations and skips that axis. The remaining rules and axes still run.

Each viewport has a `*-coverage.json` file with matched and measured counts, skipped targets and reasons, and diagnostics. Automatic discovery also records candidates excluded by visibility or the discovery size threshold. Those automatic exclusions are informational. Configure explicit selectors when coverage of specific targets matters. Selectors are queried in the document and in each open shadow root. A selector's CSS relationships stay within its tree. Audit iframe documents and closed shadow roots separately.

Use a short output-directory path on Windows. Inline URLs and non-file targets use a bounded label and stable URL hash in artifact names. Short local fixture filenames retain their readable names. Use separate folders for different runs.

Red guides mark leading content, labels, boxes, and icon centers. Blue marks trailing edges, amber marks trailing control centers, magenta marks gap deviations, and teal marks explicit references.

## Explicit alignment references

Use a reference when the project defines the line another element should follow. For example, compare the rendered left border box edge of the toolbar content with the left edge of the panel below it.

```json
{
  "alignment": [{ "selector": "#toolbar-content", "reference": "#results-panel", "edge": "left" }],
  "viewports": { "phone": { "width": 390 }, "desktop": { "width": 1440 } }
}
```

Pass the same rules as `ALIGNMENT` JSON in single-viewport CLI mode or as the `alignment` option to `window.__gridlines()`. The target selector can match multiple visible elements. The reference selector must match one visible element. Supported edges are `left`, `right`, `top`, `bottom`, `center-x`, and `center-y`. The probe compares that edge or center on both elements in viewport CSS pixels and flags differences over 1 px. Select an inner wrapper when the intended line is the start of padded content.

Add `containers` when you also want inferred guides. In a responsive plan, a viewport can override its inherited references or use `"alignment": []` to disable them.

## Annotated crops

Add `--evidence` to a single-viewport or plan run. Each viewport gets a `*-findings.json` index and a PNG crop for each finding visible in its screenshot. The crop names the elements or check, shows measured and expected values, and gives the viewport dimensions. Pink marks the measured position and teal marks the expected position where they appear in the crop. Plan manifests link to the crops from the associated deviations.

The crops use the captured viewport. Findings outside it appear in the index with `outside-capture`. Use a prep module to scroll the relevant region into view if you need a crop there.

## Responsive plans and comparison

Save a plan with named viewports. Each viewport needs a width, can override the default height of 900, and can supply its own selectors and spacing rules. Top-level `containers` and `spacing` apply when a viewport omits them.

```json
{
  "containers": ".gallery, .cards",
  "viewports": {
    "phone": {
      "width": 390,
      "height": 844,
      "spacing": [{"selector": ".gallery", "row": 10}]
    },
    "desktop": {
      "width": 1440,
      "spacing": [{"selector": ".gallery", "row": 20}, {"selector": ".cards", "row": 20, "column": 20}]
    }
  }
}
```

```bash
node scripts/audit.mts http://localhost:3000 before --plan plan.json
node scripts/audit.mts http://localhost:3000 after --plan plan.json
node scripts/compare.mts before/gridlines.json after/gridlines.json
```

Use separate output folders for each run. Plan mode writes `gridlines.json` plus a screenshot, detailed report, and coverage per viewport. Add `--prep <module>` to prepare the same state in each viewport. Compare equivalent plans and content at matching viewport names and dimensions. Stable IDs help the comparison recognize repeated elements. Without IDs it uses element types and available labels or text, so identical items can be ambiguous.

The comparison confirms a resolution when the same elements are measured against the same reference and fall within 1 px. Inferred guides also record the identities of supporting elements. A different supporting set is a changed reference even when the coordinate is unchanged. Look under `unverified` for missing measurements, ambiguous matches, and inferred references missing from older reports. Version 1 manifests only record deviations, and earlier version 2 manifests lack support identities for inferred guides. Capture the baseline again with the current script to verify those corrections.

## Options

| Option | Purpose |
|---|---|
| `PW_DIR` | Directory containing `node_modules/playwright`. Defaults to the current directory. |
| `CHROMIUM_PATH` | Path to an existing Chromium executable. |
| `CONTAINERS` | CSS selectors for alignment analysis. |
| `ALIGNMENT` | JSON array of explicit rules with `selector`, `reference`, and `edge`. |
| `SPACING` | JSON array of rules with `selector` and at least one axis, `row` or `column`. |
| `SCHEME` | `light` or `dark` to emulate a color scheme preference. |
| `SETTLE_MS` | Milliseconds to wait after page load. Defaults to 3000. |
| `TAG` | Suffix to distinguish screenshots, such as `before` or `after`. |

Pass an optional `prep.mts` file after the width to open a specific state before measuring. It default-exports an `async (page) => { … }` function that waits for the desired state. Keep local audit screenshots and reports out of version control.

For browser console use, run `node ./nelcota-gridlines/scripts/probe.mts` and paste the emitted JavaScript into the page. Call `window.__gridlines()` for guides and measurement rows or `window.__gridlinesAudit({ draw: false })` for rows, coverage, and diagnostics.
