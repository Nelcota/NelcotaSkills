# Run the Keyboard Audit in Chromium

The runner uses Node.js 26 and the project's Playwright Chromium. If Playwright is installed in another directory, set `PW_DIR` to the directory that contains `node_modules/playwright`. Use `CHROMIUM_PATH` to point to an existing Chromium executable.

From the NelcotaSkills root, run `npm ci` and `npx playwright install chromium` to prepare the checked example. In PowerShell, run both variants with the same plan. For an installed skill, run the commands from the directory that contains `SKILL.md`, drop the `./nelcota-keyboard-audit/` prefix, and set `PW_DIR` to a Playwright installation.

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

Focus selectors can match controls in the document or in open shadow roots. Use CSS selectors that identify a unique element across those roots. The runner rejects an unknown plan key or an invalid selector with exit code `2` before opening the page. The runner follows shadow hosts and assigned slots when checking whether the focused control belongs to the modal.

- `opener` is the modal trigger and must match exactly one element within `timeoutMs` of the page load. The runner then looks for it using up to `maxOpenerTabs` Tab presses, or 30 by default, then presses Enter. Enter must open the modal in the same document. Same-document URL changes, such as `pushState` or a hash update, are allowed. Navigation to another document is unsupported at any phase and ends the run with an execution error that names the phase in which it happened.
- `modal` identifies the dialog. It must open after Enter and then match exactly one element. For a native `<dialog>`, the runner verifies that it opens as a modal. `initialFocus` identifies the expected element after opening.
- `tabOrder` lists distinct elements inside the modal in cyclic forward order. Include the initial target when it is a tab stop. If initial focus is outside the sequence, list the first stop reached by Tab first and the first reached by Shift+Tab last. The runner verifies the first key press from the initial focus in each direction and a full cycle. It opens the page again in the same browser context for the reverse check when the initial element is outside the sequence.
- `returnFocus` defaults to the original opener, checked by its DOM identity. Set a different selector when focus should move to another target after Escape.
- `timeoutMs` defaults to 1500 ms. It bounds the waits for the opener to appear, opening, initial focus, closing, and the first return to the expected target.
- `tabTimeoutMs` defaults to 150 ms per key. It lets an asynchronous focus update settle. A recorded transition to an element outside the dialog fails even if focus returns before the final sample.
- `initialFocusStableMs` defaults to 350 ms. After the modal opens, focus must remain on `initialFocus` for that window, so a later move, such as one after an opening animation, fails the initial focus step instead of a later Tab step.
- `returnFocusStableMs` defaults to 350 ms. After Escape, focus must remain on the expected destination for that window. Increase it for a known delayed focus change.

Chromium can briefly move focus to browser UI at the edge of a native modal dialog. This also applies when `modal` selects an element inside that dialog or a custom element host that contains it, including a host with `display: contents`, and to a custom modal that makes the rest of the page inert. For a custom modal, every element beside the modal's composed ancestor chain, through slots and shadow hosts, must be `inert`, unrendered, or free of anything focusable at the time of the visit, so the browser UI is the only other place focus can go. A backdrop or overlay with no focusable content therefore does not need `inert`. A scroll container counts as focusable, because Chromium makes it keyboard-focusable. A browser UI visit from a custom modal that leaves any other focusable content outside `inert` fails with the detail "Focus reached the browser UI from a modal whose surroundings are not inert." Once per cycle in each direction, and once more on the first key press from an initial focus outside the sequence, the runner records that observation and uses the same key once more to verify re-entry at the expected stop. The plan can start its cycle at any stop. Use separate runs or manual checks for other dismissal paths and for focus inside closed shadow roots or frame documents.

Focus trap libraries, such as MUI FocusTrap and react-focus-lock, place focus guards just outside the dialog element. A guard is a focusable element with no content, no accessible name, and at most 1 px² of area. The probe listens for `focusin` on `window` in the capture phase. When a guard is the first element outside the modal that the key press focuses, and the press focuses nothing else but the expected stop within `tabTimeoutMs`, the runner records an `observed` step with `focusGuard` and passes the transition. The order does not matter, because a trap that redirects from its own earlier `focusin` listener reports the expected stop before the guard. A guard that keeps focus or sends it to another stop fails, as does any other focus outside the modal, even if it returns before the final sample. `coverage.focusGuardObservations` counts only guards that the browser reports through `focusin`. A guard that redirects from its own `focus` handler before `focusin` is dispatched, as Headless UI does, is never reported, so the run can pass with a count of 0. `modal` can therefore select the `role="dialog"` element itself.

## Report

The runner prints JSON and saves `keyboard-audit.json` in the output folder. The `passed` field describes the planned keyboard sequence. `coverage.phases` counts planned, passed, failed, unmeasured, and unexecuted checks. Extra observations include the keys used to reach the opener, any visits to the browser UI, and any focus guards passed, counted in `coverage.browserBoundaryObservations` and `coverage.focusGuardObservations`. The report also lists the dismissal keys planned and attempted. When initial focus is outside the sequence, the counts include the second opening and the first transition in each direction once that condition is identified.

`coverage.inventories` lists possible focus targets in the initially opened state for each run, with a marker for candidates actually observed by the keyboard probe. Candidate order is based on traversal through the DOM and its open shadow roots and slots. Use the recorded Tab steps for actual focus order, including how Chromium handles radio groups, positive `tabindex`, and custom widgets. Frame interiors are listed as uninspected. An observed frame focus is an unmeasured step. A run can pass the planned sequence while reporting partial coverage for a frame present in the inventory.

The separate `focusVisibility` result reports `manual-review-required` and lists every saved PNG in `screenshots`. The runner always saves a PNG for a failed or unmeasured step. Pass `--capture-focus` to also save captures of passing steps. The boolean `passingStepCaptures` reports whether those captures were requested, and `screenshots` lists the files. Check the rendered indicator for visibility, clipping, and obscuration, using the recorded `:focus-visible` and computed styles as supporting evidence.

Exit code `0` means the planned keyboard sequence passed. Code `1` means a planned step failed, was unmeasured, or could not run. Code `2` indicates an invalid plan or an execution error. When the error happens after the page opens, the report still lists the steps recorded so far, the message in `error`, and the remaining checks as unexecuted. Use separate output folders when comparing two runs.
