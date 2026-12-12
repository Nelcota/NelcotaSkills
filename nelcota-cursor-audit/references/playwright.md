# Run the Cursor Audit in Chromium

The script runs directly on Node.js 26 and reads the computed cursor of the element at the pointer position after moving the mouse. Run it from the root of the audited project and pass the script's absolute path, which is in the `scripts` directory next to `SKILL.md`. The script loads Playwright from the current directory, so it uses the project's installation. If Playwright is installed elsewhere, set `PW_DIR` to the directory containing `node_modules/playwright`. Set `CHROMIUM_PATH` to use an existing Chromium executable.

If the project has no Playwright installation, install one outside it:

```powershell
$env:PW_DIR = Join-Path ([IO.Path]::GetTempPath()) 'nelcota-cursor-pw'
npm.cmd install --prefix $env:PW_DIR playwright@1.65.2
node (Join-Path $env:PW_DIR 'node_modules/playwright/cli.js') install chromium
```

This PowerShell example audits the local fixture. Set `$skill` to the directory containing `SKILL.md`; from the NelcotaSkills root, `Resolve-Path ./nelcota-cursor-audit` gives it. The first audit samples hover points and reports the planned drag as skipped. The second runs the drag and requires it to be measured.

```powershell
$skill = (Resolve-Path ./nelcota-cursor-audit).Path
$audit = Join-Path $skill 'scripts/audit.mts'
$plan = Join-Path $skill 'examples/controls.json'
$demo = Join-Path ([IO.Path]::GetTempPath()) ('nelcota-cursor-' + [Guid]::NewGuid().ToString('N') + '.html')
node (Join-Path $skill 'examples/controls.mts') $demo
$page = [Uri]::new($demo).AbsoluteUri
node $audit $page $plan
node $audit $page $plan --allow-drag --strict
```

In any shell, the command accepts an HTTP, HTTPS, or `file:` URL and the path to a JSON plan.

## Discover sample points

Run this from the project root, replacing the path with the script's absolute path:

```bash
node /path/to/nelcota-cursor-audit/scripts/audit.mts http://localhost:3000 - --discover
```

Discovery samples controls that can receive the pointer in the initial viewport, including controls in open shadow roots. It covers centers, horizontal edges, icons where present, and visible static points on surrounding cards or list items, also when the card is outside the control's shadow root. Sample labels use the control's `aria-label` or its visible text, including text in its open shadow root. It uses native controls, editable regions, common ARIA roles, and explicitly draggable elements as candidates. The roles include buttons, links, checkboxes, radios, switches, sliders, spin buttons, text boxes, search boxes, tabs, tree items, grid cells, menu items, options, and combo boxes. A disabled control with `pointer-events: none` is also sampled when the pointer reaches the element behind it. Its sample records the cursor of that element and sets `disabledPointerPassThrough`. When a DOM path also matches an element across a shadow boundary, the generated selector ends with `>> nth=` to select the discovered element. Inspect offscreen controls, closed shadow roots, frame documents, and app-specific controls separately. Use `menus` for dropdowns that must be opened.

To apply project conventions, pass a plan plus `--discover`. For example, `{"discovery":{"maxControls":40,"expect":{"button":"pointer","surface":"default"}}}` also accepts `link`, `text`, `disabled`, `drag`, and `other` expectations. Each control gets the first category that applies:

- `disabled`: the control matches `:disabled`, or the control or an ancestor has `aria-disabled="true"`. A disabled fieldset disables its form controls, except those in its first legend, but not its links or ARIA widgets.
- `drag`: `draggable="true"`.
- `link`: `a[href]` or `role="link"`.
- `button`: `<button>`, `role="button"`, and button, submit, and reset inputs.
- `text`: `<textarea>`, editable regions, `role="textbox"` or `role="searchbox"`, and text-like inputs without a type or with type `text`, `search`, `email`, `number`, `tel`, `url`, or `password`.
- `other`: everything else, including `<select>`, `<summary>`, checkboxes, radios, ranges, date and color inputs, tabs, sliders, switches, spin buttons, tree items, grid cells, menu items, options, combo boxes, and elements with `aria-haspopup`.

Chromium computes `default` for native checkboxes, radios, and `<select>`, so a single `other` expectation rarely fits a whole screen. Omit categories whose cursor depends on the state or browser. Any explicit `checks` in the plan still run, after the discovered points are measured, so a planned drag that changes the page cannot invalidate them. The report includes a reusable `discovery.plan` with generated checks. DOM paths are a fallback for elements without a unique ID. Their checks have `unstableSelector: true`, including every selector that ends with `>> nth=`, because they select a different element when the page structure changes. Replace them with stable selectors before using the plan for regression checks.

Discovery of the initial viewport starts once the page fires `load`. A client-rendered page may not have its controls yet, so discovery finds none and, without `--strict`, the run still passes. Set `discovery.ready` to a CSS selector that matches exactly one element and becomes visible when the content has rendered, such as `{"discovery":{"ready":"#app[data-loaded]"}}`. Discovery then waits for it, up to `timeout`, with the same query as menu readiness. If it never becomes ready, the run exits with code `2`. Menus use their own `ready` instead.

The default cap is 30 controls in the initial viewport and 30 per menu. A truncated discovery, an unmeasured discovered point, or a run with no checks returns exit code `1` with or without `--strict`. `--strict` adds one case: an initial discovery that finds no controls returns `1` even if planned checks pass. Discovery adds hover samples only. A drag still needs a planned gesture and `--allow-drag`.

## Measure open dropdowns

Add a `menus` entry for each dropdown or submenu state. Each entry starts from a fresh navigation to the supplied URL and runs the explicit `open` steps in order. Target triggers only. A step can `click` or `hover`, using the same interaction that opens the menu in the app. The script waits for the menu and for `aria-busy="true"` to clear on its container. It samples the rendered controls, including ARIA menu items and listbox options, and scrolls each discovered item into view. It does not select an item. If an item with `pointer-events: none` is disabled and the pointer hits its ancestor, the report records the cursor of that ancestor and sets `disabledPointerPassThrough`. This runs with or without `--discover`, which controls discovery of the initial viewport.

```json
{
  "checks": [{ "selector": "#actions-trigger", "expect": "pointer" }],
  "menus": [
    {
      "selector": "#actions-menu",
      "ready": "#actions-menu[data-state=loaded]",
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

Use a unique CSS selector for each menu container, including menus rendered in a portal. Prefer the element with `role="menu"` or `role="listbox"`. If the selected container is a wrapper without either role, the script measures the wrapper's own controls, such as a search field, together with the items of every visible `menu` or `listbox` inside it that the plan does not declare separately. If the wrapper contains such containers but none becomes visible within 500 ms of the wrapper being ready, the menu report includes an `error` and its coverage is at most `partial`. For asynchronously populated menus, set `ready` to a selector that matches exactly one element and becomes visible when the items have loaded, such as a state attribute on the container. A selector that matches every loaded item never becomes ready. Skip `ready` when the container already exposes `aria-busy` during loading. Selectors for containers, readiness, and `itemSelector` are standard CSS. They are checked in the document and in each open shadow root separately, so a combinator cannot cross a shadow boundary: write `#menu`, not `x-host #menu`. When both signals are configured, discovery runs only while the readiness selector is visible and the container is idle. Each menu owns its own items, including items inside ordinary groups or assigned to slots. Items inside nested menus and listboxes, or inside another container declared in the plan, belong to that nested container. Use `itemSelector` to add custom actionable descendants. Optional menu `checks` can sample static surfaces or specific coordinates with the same fields as top-level checks. Coverage counts the automatically generated item points.

The report includes `discovery.coverage` for the initial viewport and a separate `coverage` for each menu. The counts include `matchedSamples`, `mismatchedSamples`, `observedSamples` for points without an expected cursor, and `unmeasuredSamples` for points that could not be verified. `measuredSamples` sums matches, mismatches, and observations.

`sampled` means all generated points were measured within the discovered state. `partial` means some points were measured, but other points were unavailable, discovery hit its cap, or the rendered items fell short of the declared set. `unmeasured` means zero points were measured. For menus with a positive `aria-setsize`, the report includes `declaredItems` and `renderedSetItems`. Each `menu`, `listbox`, or `group` that holds the items counts its largest declared set separately, and the report adds up the counts. Groups inside one `menu` or `listbox` that declare the same size, such as virtualized sections that give every option the list-wide size, count as one set. When present, valid distinct `aria-posinset` values identify rendered positions. An item with `aria-setsize="-1"` gives `unknownItemCount: true`. Inspect native browser pickers directly and verify virtualized or paginated options across loaded states, including lists without a declared size. Partial or unmeasured menu coverage and cursor mismatches return exit code `1`. A readiness failure includes an error in the menu report with the number of elements matched by `selector` and `ready`.

## Plan and report

- `viewport` sets the width and height in CSS pixels. It defaults to 1440 × 900.
- `timeout` sets how long each Playwright action and each readiness wait can take, from 100 to 60000 milliseconds. It defaults to 5000.
- `discovery` accepts `maxControls`, `ready`, and `expect`, as described in [Discover sample points](#discover-sample-points). Unknown keys at any level of the plan, such as `expected` in a check, are rejected with exit code `2` and a message naming the key and its place.
- Each entry in `checks` requires a unique `selector` on the main page and may include a `label`. To check different areas of a component, repeat the selector with different sample points or select its descendants.
- `at: [x, y]` gives fractions of the element's bounding box from the top left. Each fraction is at least 0 and less than 1. The default is `[0.5, 0.5]`. To sample outside the actionable area, select an adjacent area and sample a point inside it.
- `expect` compares the computed `cursor` with the expected value. Omit it for an observation only. Visually confirm native cursor behavior when the computed value is `auto`. The report includes the hit element and its relation to the selected control. Unmeasured samples include a `reason` and a machine-readable `reasonCode`, including `covered`, `outside-viewport`, `no-visible-box`, `iframe-content`, and `no-hit`. `inspection-error` means Playwright could not reach the control before the pointer moved, and `reason` holds its message. A selector that matches several elements gets it at once, and one that matches nothing gets it after `timeout`. `selector-count` means the selector matched one element when the pointer moved but several when the cursor was read, for example because hovering duplicated the control. `target-missing` means the selected control left the document, for example because hovering replaced it. Both include `selectorMatches`. For a point inside an iframe, audit the frame's document separately when it can be opened directly.
- `target-changed` means an automatically discovered control disappeared, was replaced, or changed identifying content before the point could be measured. The script compares the control's identifying content before moving the pointer, and only the element's identity when reading the cursor. A tooltip or label that the hover itself adds therefore does not invalidate the sample, and later samples of the same control, or of a card or control around it, start from that state. `invisible-target` means the selected control received the pointer despite being invisible, for example because an ancestor had zero opacity. Before reporting it, the script lets finite transitions and animations of `opacity` or `visibility` on the control and its ancestors finish, so a control that the hover fades in, such as a row action, is measured. Animations of other properties are not awaited, and the wait is capped at two seconds per control across all of its samples. This result retains the hit and cursor evidence.
- `drag.by: [dx, dy]` sets the offset in CSS pixels. Optional `expectDuring` and `expectAfter` values apply at the destination before and after release. Dragging requires `--allow-drag`, which presses and releases the mouse and can trigger application events. Use it on a test screen when the task calls for a drag. The destination samples read the element at the point, even when the drag duplicates the selected element. Then `selectorMatches` gives the number of matches. When the gesture starts native drag and drop, the browser or OS shows drag feedback instead of the CSS cursor. The script detects it from a `dragstart` event that the page did not cancel, so links and images whose native drag the app prevents are measured normally. The `during` sample of a native drag is unmeasured with `native-drag`, so verify that feedback visually. It fails the run only when the check sets `expectDuring`. A drag that cannot start has a `reasonCode`: `drag-start-unavailable` when the start point is covered or disabled, or `drag-end-outside-viewport`.

The script writes JSON to standard output. Each check has `source: "planned"` or `source: "discovered"`, so report automatic coverage separately from planned checks. Exit code `1` means the run found a mismatch, encountered an unmeasured point, or had incomplete discovery. With `--strict`, any planned drag marked `skipped` also gives exit code `1`. `--allow-drag` enables the gesture. Exit code `2` means execution failed, including an invalid plan or a `discovery.ready` selector that never became ready. Check OS cursor effects and iframe content manually. [Playwright Mouse](https://playwright.dev/docs/api/class-mouse)
