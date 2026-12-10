---
name: nelcota-keyboard-audit
description: Audit keyboard navigation and focus in a web modal. Use to verify the Tab sequence, initial and visible focus, focus containment, Escape dismissal, and where focus returns after the modal closes.
---

# Nelcota Keyboard Audit

Audit one modal in its real page context. Identify its opener, expected initial focus, intended Tab order, and return target. Use the [WAI modal dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) and the product's workflow to choose expectations.

1. Use [the Chromium runner](references/playwright.md) to reach the opener by Tab and activate it with Enter. Use a test page where opening the modal is safe and does not navigate to another document.
2. Check initial focus and follow Tab and Shift+Tab through the modal. When the initial focus is a heading or another element outside the Tab sequence, start each direction from a fresh opening. Use the candidate inventory to investigate additional controls and frame boundaries. Verify keyboard order with the recorded key presses.
3. Close with Escape and check that focus settles on the original opener or the alternate target specified by the workflow. Inspect other dismissal paths separately when they are in scope.

Report the screen, modal, key sequence, expected and observed targets, and the first failing step with its screenshot. Include phases that were unmeasured or skipped after a failure. Run with `--capture-focus` to save screenshots for passing steps too, then review them to confirm that the focus indicator is visible and unobscured. The runner records `:focus-visible` and computed styles as supporting evidence. When fixing a defect, repeat the same plan to confirm the focus path.
