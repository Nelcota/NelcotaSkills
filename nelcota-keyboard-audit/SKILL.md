---
name: nelcota-keyboard-audit
description: Audit keyboard navigation and focus in a web modal or dialog. Use to verify the Tab sequence, initial and visible focus, focus containment, Escape dismissal, and where focus returns after the modal closes.
---

# Nelcota Keyboard Audit

Audit one modal in its real page context. Identify its opener, expected initial focus, intended Tab order, and return target. Use the [WAI modal dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) and the product's workflow to choose expectations.

1. Write the plan JSON with the fields described in [the Chromium runner reference](references/playwright.md#plan). Run [`scripts/audit.mts`](scripts/audit.mts) from the audited project's root by its absolute path, with the app's URL, such as a local development server, the plan, and an output folder. The runner reaches the opener by Tab and activates it with Enter. Use a test page where opening the modal is safe and does not navigate to another document.
2. Check initial focus and follow Tab and Shift+Tab through the modal. When the initial focus is a heading or another element outside the Tab sequence, each direction must start from a fresh opening. The runner reopens the page and the modal for the reverse direction itself. Use the candidate inventory to investigate additional controls and frame boundaries. Verify keyboard order with the recorded key presses.
3. Close with Escape and check that focus settles on the original opener or the alternate target specified by the workflow. Inspect other dismissal paths separately when they are in scope.

Exit code `0` means the planned sequence passed, `1` means a step failed or was unmeasured, and `2` means an invalid plan or an execution error. Steps with status `observed` are informational. That includes a `browserBoundary` visit to the browser UI at the edge of a native modal dialog or of a modal that makes the rest of the page inert, which is not a focus leak when the next key re-enters at the expected stop, and a `focusGuard` step for an empty focus trap guard that returns focus to the expected stop within the same key press.

Report the screen, modal, key sequence, expected and observed targets, and the first failing step with its screenshot. Include phases that were unmeasured or skipped after a failure. Run with `--capture-focus` to save screenshots for passing steps too, then review them to confirm that the focus indicator is visible and unobscured. The runner records `:focus-visible` and computed styles as supporting evidence. When fixing a defect, repeat the same plan to confirm the focus path.
