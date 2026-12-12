---
name: nelcota-keyboard-audit
description: Audit keyboard navigation in a web modal or dialog. Use for initial focus, Tab and Shift+Tab cycles, focus leaks, Escape dismissal, focus return, and visible focus indicators.
---

# Nelcota Keyboard Audit

Define the expected opener, initial focus, cyclic order, and return target using the product workflow and [modal dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/). Use a test page where activating the opener with Enter stays in the same document.

## Exercise the keyboard path

Adapt the [example plan](examples/modal.json) using [the runner options](references/playwright.md#plan). Use unique CSS selectors. Run [audit.mts](scripts/audit.mts) by absolute path from the app's Playwright project with Node 26 and Chromium.

```sh
node "/path/to/nelcota-keyboard-audit/scripts/audit.mts" http://localhost:3000/settings plan.json out --capture-focus
```

1. Verify that Tab reaches the opener and Enter opens the modal. Check that focus settles on the intended element through any opening animation.
2. Follow recorded Tab and Shift+Tab transitions. The candidate inventory helps locate missed controls. Actual key presses establish order. If initial focus sits outside the cycle, the runner opens the modal afresh for the reverse direction.
3. Press Escape and verify stable focus on the original opener or the planned alternative. Test other dismissal paths separately when requested.

## Interpret the evidence

Read `keyboard-audit.json`. A `browserBoundary` or `focusGuard` observation can be expected when the runner confirms re-entry at the intended stop. Investigate unexpected outside focus, including transient leaks. Check uninspected frame interiors and closed shadow roots separately.

Exit 0 confirms the planned sequence only. Exit 1 indicates a failed or incomplete sequence. Exit 2 indicates invalid input or execution error. Review the captured PNGs for a visible, unobscured indicator even on passing steps. Computed styles and `:focus-visible` alone cannot establish visibility.

Report the modal, keys, expected and observed targets, first failure and screenshot, skipped phases, and visual verdict. Repeat the same plan after a requested fix.
