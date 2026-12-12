---
name: nelcota-form-audit
description: Audit browser forms for field feedback, payload errors, lost input after a failed submit, retry behavior, and duplicate POSTs from clicks or Enter.
---

# Nelcota Form Audit

Define expected errors, success feedback, and retry behavior from the product contract. Use synthetic values on a local or test page. Keep validation, server failure, and duplicate submission as separate scenarios.

## Prepare the run

Adapt the [registration plan](examples/registration.json) using the [runner reference](references/playwright.md#plan). The runner accepts required text-like controls and same-origin POSTs through fetch or XHR with in-page feedback. Use the endpoint path only. Add `expectedJson` for a payload contract. Limit `ignoreWrites` to unrelated requests such as analytics.

Run [audit.mts](scripts/audit.mts) by absolute path from the app's Playwright project with Node 26 and Chromium. Use a fresh output folder.

```sh
node "/path/to/nelcota-form-audit/scripts/audit.mts" http://localhost:3000/register plan.json out
```

## Verify each transition

1. **Invalid input.** Submit empty, then isolate each missing or malformed value. Check that the visible message explains the correction, references the right field, and accompanies an accessible invalid state. Expect no writes or unrelated field errors.
2. **Server failure.** Confirm the valid POST followed activation. Look for new feedback after the mocked 503. Verify values survive delayed updates and retry without refilling when supported. Match `observationMs` to known debounce or retry delays.
3. **Duplicate submission.** Hold a valid request. Attempt a second click and Enter in separate runs. Verify each activation was attempted or blocked, exactly one POST occurred through the observation window, and confirmation followed its response.

## Report

Read `form-audit.json`. Exit 0 means planned checks passed. For exit 1, distinguish failures from `unmeasured` and `manual-review` using `evidence.reason` and screenshots. Exit 2 indicates invalid input or execution failure. Inspect native validation bubbles, unsupported controls, redirects, and cross-origin submissions separately where applicable.

Give the scenario, field or request, expectation, observed evidence, and any coverage gap. Keep submitted values private. Rerun the same plan after a requested fix.
