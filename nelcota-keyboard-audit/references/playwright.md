# Run the Keyboard Audit in Chromium

The runner uses Node.js 26 and the project's Playwright Chromium. If Playwright is installed in another directory, set `PW_DIR` to the directory that contains `node_modules/playwright`. Use `CHROMIUM_PATH` to point to an existing Chromium executable.

From the NelcotaSkills root, run `npm ci` and `npx playwright install chromium` to prepare the checked example. In PowerShell, run both variants with the same plan.

```powershell
$fixture = (Resolve-Path './nelcota-keyboard-audit/examples/modal.html').Path
$url = [Uri]::new($fixture).AbsoluteUri
$plan = './nelcota-keyboard-audit/examples/modal.json'
$output = Join-Path ([IO.Path]::GetTempPath()) ('nelcota-keyboard-' + [Guid]::NewGuid())
node ./nelcota-keyboard-audit/scripts/audit.mts $url $plan (Join-Path $output 'correct') --capture-focus
node ./nelcota-keyboard-audit/scripts/audit.mts "${url}?variant=broken" $plan (Join-Path $output 'broken')
```

The [correct example](../examples/modal.html) uses the browser's native modal behavior. The broken variant deliberately sends focus to **View activity** after Escape. Both use the [same plan](../examples/modal.json).

## Plan

Focus selectors can match controls in the document or in open shadow roots. Use selectors that identify a unique control across those roots. The runner follows shadow hosts and assigned slots when checking whether the focused control belongs to the modal.

- `opener` is the modal trigger. The runner looks for it using up to `maxOpenerTabs` Tab presses, or 30 by default, then presses Enter.
- `modal` identifies the dialog. `initialFocus` identifies the expected element after opening.
- `tabOrder` lists the expected tab stops inside the dialog in forward order. Include the initial target when it is a tab stop. If the initial target is a static heading, list the first tab stop reached from it first. The runner verifies a full cycle in each direction.
- `returnFocus` defaults to `opener`. Set it when the workflow calls for a different target after Escape closes the modal.
- `timeoutMs` defaults to 1500. Increase it for a known opening or closing transition.

Use unique CSS selectors in the main document. Keep the plan focused on the controls relevant to this modal. Chromium can briefly move focus to browser UI at the edge of a native dialog. The runner records that observation and uses the same key once more to verify that focus re-enters the dialog at the expected edge. A transition to any control outside the dialog fails.

## Report

The runner prints JSON and saves `keyboard-audit.json` in the output folder. The `passed` field describes the keyboard sequence. The separate `focusVisibility` result reports `manual-review-required`. The runner saves a PNG for a failed step. Pass `--capture-focus` to also save captures of passing steps. Check the rendered indicator for visibility, clipping, and obscuration, using the recorded `:focus-visible` and computed styles as supporting evidence.

Exit code `0` means the planned keyboard sequence passed. Code `1` means a step failed. Code `2` indicates an invalid plan or an execution error. Use separate output folders when comparing two runs.
