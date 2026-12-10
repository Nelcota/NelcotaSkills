# Run the Cursor Audit in Chromium

The script runs directly on Node.js 26 and reads the computed cursor of the element at the pointer position after moving the mouse. Use the project's Playwright installation. If Playwright is installed elsewhere, set `PW_DIR` to the directory containing `node_modules/playwright`. Set `CHROMIUM_PATH` to use an existing Chromium executable.

Run this PowerShell example from the NelcotaSkills root.

```powershell
$env:PW_DIR = Join-Path ([IO.Path]::GetTempPath()) 'nelcota-cursor-pw'
npm.cmd install --prefix $env:PW_DIR playwright
node (Join-Path $env:PW_DIR 'node_modules/playwright/cli.js') install chromium
$demo = Join-Path ([IO.Path]::GetTempPath()) ('nelcota-cursor-' + [Guid]::NewGuid().ToString('N') + '.html')
node ./nelcota-cursor-audit/examples/controls.mts $demo
$page = [Uri]::new($demo).AbsoluteUri
node ./nelcota-cursor-audit/scripts/audit.mts $page ./nelcota-cursor-audit/examples/controls.json
```

In any shell, the command accepts an HTTP, HTTPS, or `file:` URL and the path to a JSON plan. For a personal installation, find the script and examples in the directory containing `SKILL.md`.

## Discover sample points

```bash
node scripts/audit.mts http://localhost:3000 - --discover
```

Discovery samples controls visible in the initial viewport. It covers centers, horizontal edges, icons where present, and visible static points on surrounding cards or list items. It uses native controls, common ARIA roles, and explicitly draggable elements as candidates. Extend the plan manually for offscreen controls, shadow roots, frame documents, and app-specific controls. Use `menus` for dropdowns that must be opened.

To apply project conventions, pass a plan plus `--discover`. For example, `{"discovery":{"maxControls":40,"expect":{"button":"pointer","surface":"default"}}}` also accepts `link`, `text`, `disabled`, `drag`, and `other` expectations. Omit categories whose cursor depends on the state or browser. Any explicit `checks` in the plan still run. The report includes a reusable `discovery.plan` with generated checks. DOM paths are a fallback for elements without a unique ID, so replace them with stable selectors before using the plan for regression checks.

The default cap is 30 controls per run. A truncated discovery or a run with no checks returns exit code `1`. Discovery adds hover samples only. A drag still needs a planned gesture and `--allow-drag`.

## Measure open dropdowns

Add a `menus` entry for each dropdown or submenu state. Each entry starts from a fresh navigation to the supplied URL and runs the explicit `open` steps in order. Target triggers only. A step can `click` or `hover`, using the same interaction that opens the menu in the app. The script waits for the menu and samples its visible controls, including ARIA menu items and listbox options, without selecting an item. This runs with or without `--discover`, which controls discovery of the initial viewport.

```json
{
  "checks": [{ "selector": "#actions-trigger", "expect": "pointer" }],
  "menus": [
    {
      "selector": "#actions-menu",
      "open": [{ "selector": "#actions-trigger", "action": "click" }],
      "checks": [{ "selector": "#actions-heading", "expect": "default" }]
    },
    {
      "selector": "#export-menu",
      "open": [
        { "selector": "#actions-trigger", "action": "click" },
        { "selector": "#export-trigger", "action": "hover" }
      ]
    }
  ]
}
```

Use a unique CSS selector for each menu container, including menus rendered in a portal. Optional menu `checks` can sample static surfaces, offscreen items, or custom controls with the same fields as top-level checks. The `discovery` cap and expectations also apply to each menu. The report records opening errors, truncation, and samples per menu. A menu with no samples, failed samples, or incomplete discovery returns exit code `1`. Inspect native browser pickers and any open states that require a different setup directly in the browser.

## Plan and report

- `viewport` sets the width and height in CSS pixels. It defaults to 1440 × 900.
- Each entry in `checks` requires a unique `selector` on the main page and may include a `label`. To check different areas of a component, repeat the selector with different sample points or select its descendants.
- `at: [x, y]` gives fractions of the element's bounding box from the top left. Each fraction is at least 0 and less than 1. The default is `[0.5, 0.5]`. To sample outside the actionable area, select an adjacent area and sample a point inside it.
- `expect` compares the computed `cursor` with the expected value. Omit it for an observation only. Visually confirm native cursor behavior when the computed value is `auto`. The report includes the hit element and its relation to the selected control. Unmeasured samples include a `reason` and a machine-readable `reasonCode`, including `covered`, `outside-viewport`, `iframe-content`, and `no-hit`. For a point inside an iframe, audit the frame's document separately when it can be opened directly.
- `drag.by: [dx, dy]` sets the offset in CSS pixels. Optional `expectDuring` and `expectAfter` values apply at the destination before and after release. Dragging requires `--allow-drag`, which presses and releases the mouse and can trigger application events. Use it on a test screen when the task calls for a drag.

The script writes JSON to standard output. Exit code `1` means the run found a mismatch, encountered an unmeasured point, or had incomplete discovery. Exit code `2` means execution failed. A `skipped` drag means the script measured only hover on that handle. Check OS cursor effects and iframe content manually. [Playwright Mouse](https://playwright.dev/docs/api/class-mouse)
