# Run the Form Audit in Chromium

The runner uses Node.js 26 and Playwright Chromium. Use the project's Playwright installation or set `PW_DIR` to the directory containing `node_modules/playwright`. Set `CHROMIUM_PATH` to use an existing Chromium executable.

From the repository root, run `npm ci` and `npx playwright install chromium`. Start the local registration example in one terminal.

```bash
node nelcota-form-audit/examples/site.mts
```

If port 4173 is in use, run `node nelcota-form-audit/examples/site.mts 0` and use the printed URL. In another terminal, audit both variants with the [same JSON plan](../examples/registration.json). Use temporary or ignored output directories.

```bash
node nelcota-form-audit/scripts/audit.mts "http://127.0.0.1:4173/" nelcota-form-audit/examples/registration.json out/form-correct
node nelcota-form-audit/scripts/audit.mts "http://127.0.0.1:4173/?variant=broken" nelcota-form-audit/examples/registration.json out/form-broken
```

The [registration fixture](../examples/registration.html) supports both variants. The broken variant clears its fields after a mocked HTTP 503 and accepts two submits while the first request is pending.

## Plan

- `form` and `submit` select the form and its submit control. The submit and field selectors are scoped to the form.
- `endpoint` is the same-origin path of the registration POST. The runner fulfills it in Chromium and blocks other write requests in the test context. Use a test page with synthetic values.
- `fields` lists the required text fields. Each field has a unique `selector`, a valid test `value`, and an `error` with a page-level `selector` and optional expected `text`. Use visible inline feedback and associate it with the control using `aria-describedby` or `aria-errormessage` with `aria-invalid="true"`.
- `serverError` and `success` specify message selectors and optional expected text. Provide `failureBody` and `successBody` when the app expects a particular JSON response. The responses use HTTP 503 and 200.
- `timeoutMs` defaults to 2500. `observationMs` defaults to 300. The duplicate check observes requests while the first POST is held and again after the success message appears. Increase the window for a known debounce or delayed retry.

This runner covers required inputs that can be filled through Playwright and submit flows that render feedback in the browser. For a form with only browser-native validation bubbles, verify the bubbles manually or use a plan for the form's inline messages. [WAI form notifications](https://www.w3.org/WAI/tutorials/forms/notifications/)

## Report

The runner prints JSON and saves `form-audit.json`. The empty and isolated-field checks report message visibility and request counts. The server-error check records which fields were preserved without printing their values. The duplicate check counts requests before releasing the first response, then verifies the visible confirmation.

Each scenario records the submit outcome. An empty form with a disabled submit can block the POST while leaving the required feedback unverified. The runner still completes the other scenarios. In the duplicate check, a disabled or hidden submit control counts as blocked. A missing, ambiguous, or unreachable control leaves the second attempt unverified.

Failed checks include PNG screenshots. Exit code `0` means all checks passed, `1` means at least one behavior check failed, and `2` means an invalid plan or an execution error.
