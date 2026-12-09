---
name: nelcota-keyboard-audit
description: Audit keyboard navigation and focus in a web modal. Use to verify the Tab sequence, initial and visible focus, focus containment, Escape dismissal, and where focus returns after the modal closes.
---

# Nelcota Keyboard Audit

Audit one modal in its real page context. Identify its opener, expected initial focus, intended Tab order, and return target. Use the [WAI modal dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) and the product's workflow to choose expectations.

1. Use [the Chromium runner](references/playwright.md) to reach the opener by Tab and activate it with Enter. Use a test page where opening the modal is safe.
2. Check initial focus and follow Tab and Shift+Tab through the modal. Inspect the focused element in the screenshots to verify that the indicator is visible and unobscured. The report records `:focus-visible` and style evidence for inspection.
3. Close with Escape and check the return target. Expect the opener by default. Document cases where the completed workflow moves focus to another control.

Report the screen, modal, key sequence, expected and observed targets, and the first failing step with its screenshot. When fixing a defect, repeat the same plan to confirm the focus path.
