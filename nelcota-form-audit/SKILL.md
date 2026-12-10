---
name: nelcota-form-audit
description: Audit feedback and submission on a web form. Use to check empty submissions, field-level error messages, preservation of entered data after a server error, and duplicate requests during submission.
---

# Nelcota Form Audit

Audit one form and its submission flow in Chromium. Use synthetic values and a local or test page. Set the expected field errors and the server-error and success messages from the product's behavior.

1. Submit the empty form. Then fill every other required field and check each field error in isolation. Verify that the error text is visible, linked to the field, and gives enough information to correct it.
2. Submit valid data against a mocked server error. Check the error message and compare the field values before and after it appears.
3. Hold a valid submission pending and try the submit button again. Check that one POST was sent and that the first request produces the expected confirmation.

When the request includes a JSON payload contract, add the expected fields to the audit plan.

Use the [Playwright runner and registration example](references/playwright.md). Report the failed check, field or request, expected behavior, observed evidence, and screenshot when available. Repeat the same plan after changing the form.
