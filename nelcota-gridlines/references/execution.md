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

A spacing selector with no matches produces a terminal warning. Rules with matches still run. In an interactive browser, the warning appears in the console.

The terminal reports alignment rows, gaps, and deviations. An audit with zero measured rows and gaps exits with code `1` and still writes the JSON and PNG. Use `--strict` in CI to also fail on measured deviations or unmatched spacing selectors. The JSON report remains an array of container results.

## Options

| Option | Purpose |
|---|---|
| `PW_DIR` | Directory containing `node_modules/playwright`. Defaults to the current directory. |
| `CHROMIUM_PATH` | Path to an existing Chromium executable. |
| `CONTAINERS` | CSS selectors for alignment analysis. |
| `SPACING` | JSON array of rules with `selector` and at least one axis, `row` or `column`. |
| `SCHEME` | `light` or `dark` to emulate a color scheme preference. |
| `SETTLE_MS` | Milliseconds to wait after page load. Defaults to 3000. |
| `TAG` | Suffix to distinguish screenshots, such as `before` or `after`. |

Pass an optional `prep.mts` file after the width to open a specific state before measuring. It default-exports an `async (page) => { … }` function that waits for the desired state. Keep local audit screenshots and reports out of version control.

For browser console use, run `node ./nelcota-gridlines/scripts/probe.mts` and paste the emitted JavaScript into the page. Then call `window.__gridlines()`.
