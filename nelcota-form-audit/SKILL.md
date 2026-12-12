---
name: nelcota-form-audit
description: Audit feedback and submission on a web form. Use to check empty submissions, field-level error messages, preservation of entered data after a server error, and duplicate requests during submission.
---

# Nelcota Form Audit

Audit one form and its submission flow in Chromium. Use synthetic values and a local or test page. Set the expected field errors and the server-error and success messages from the product's behavior.

1. Submit the empty form and verify the expected errors. Check each field in isolation, including product-specific malformed values. Verify that the visible message is linked to the actual field, gives enough information to correct it, and leaves valid fields free of errors.
2. Submit valid data against a mocked server error. Verify that the POST followed the activation, the response produces new feedback, and the values survive the post-response observation window. Exercise a retry when the workflow allows one.
3. In separate runs, hold a valid submission pending and try a second click and Enter from a relevant field. Verify that only the original POST is sent and that the user sees the expected confirmation.

When the request includes a JSON payload contract, add the expected fields to the audit plan.

Use the [Playwright runner and registration example](references/playwright.md). Write the JSON plan with the fields and limits described there, starting from the registration example. Run [`scripts/audit.mts`](scripts/audit.mts) from the audited project's root by its absolute path, with the form's URL, the plan, and an output folder. The runner supports text fields and `fetch` or `XMLHttpRequest` submissions to a same-origin endpoint path. It cannot audit an endpoint on another origin, a native form submission, or a flow that redirects after the response. It reports those submission checks as unmeasured. List only analytics or similar writes in `ignoreWrites`. A prefix that covers the endpoint or the whole origin is rejected.

Exit code `0` means every check passed. Code `1` means at least one check failed, could not be measured, or needs manual review: read each check's `status` and `evidence.reason` in `form-audit.json`. Code `2` means an invalid plan or URL, or an execution error, and stderr gives the reason. Report the failed, unmeasured, or manual-review check, field or request, expected behavior, observed evidence, and screenshot when available. Repeat the same plan after changing the form.
