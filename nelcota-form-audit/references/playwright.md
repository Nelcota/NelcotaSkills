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
- `expectedJson` optionally specifies the top-level fields a JSON POST must contain. Each specified value is compared exactly, including any nested object or array. Other top-level fields are allowed. The report lists missing and mismatched field names and omits submitted values.
- `fields` lists the required text fields. Each field has a unique `selector`, a valid test `value`, and an `error` with a page-level `selector` and optional expected `text`. An optional `invalidCases` array adds isolated checks with non-empty `value` entries. Each uses the field's default error or an explicit `error` object. The other fields should remain valid. Use visible inline feedback and associate it with the control using `aria-describedby` or `aria-errormessage` with `aria-invalid="true"`.
- `emptySubmitFields` defaults to all the field selectors in the plan. Set it to a subset when the product deliberately shows fewer errors on an empty submit.
- `serverError` and `success` specify message selectors and optional expected text. Provide `failureBody` and `successBody` when the app expects a particular JSON response. The responses use HTTP 503 and 200. By default, the 503 scenario also clicks submit again without refilling and verifies the successful response. Set `retryAfterError` to `false` when the flow intentionally offers no retry.
- `enterTarget` optionally selects the field or control that receives Enter while the first POST is held. The runner otherwise chooses the last available single-line input listed in `fields`. Run separate plans for any additional Enter paths in scope.
- `timeoutMs` defaults to 2500 and controls how long the runner waits for controls, requests, and feedback. `observationMs` defaults to 300 and bounds the repeated field checks after the server error and the extra-request checks before and after releasing the held response. Increase it for a known debounce, delayed state update, or retry.

This runner covers required inputs that can be filled through Playwright and submit flows that render feedback in the browser. For a form with only browser-native validation bubbles, verify the bubbles manually or use a plan for the form's inline messages. [WAI form notifications](https://www.w3.org/WAI/tutorials/forms/notifications/)

## Report

The runner prints JSON and saves `form-audit.json`. `coverage` counts passed, failed, unmeasured, and manual-review scenarios, and reports whether the follow-up retry was planned or executed. A missing or ambiguous form or field leaves the corresponding scenario unmeasured and reports the selector and match count. A message whose clipping cannot be verified reports `manual-review`. Inspect the screenshot to determine whether users can read it.

The empty and isolated-field checks record feedback and request counts. When invalid input disables submit, they still require the expected visible, associated feedback and zero write requests. The server-error check samples the preserved fields repeatedly after the response and omits their values from the JSON. The runner looks for new response feedback after releasing the mock, including a repeated message that is observed disappearing and reappearing. An unchanged visible message cannot confirm the response.

The network report uses the time of the actual trusted activation to distinguish POSTs seen before and after the action. Posts whose start cannot be tied to the browser trace are reported separately. Duplicate checks use separate runs for the second click and Enter. They record the input, POST counts while pending and after response release, and the outcome of the second activation. A natively disabled or hidden button blocks the click. For a reachable `aria-disabled` button, the runner performs a real click and checks the network. Missing, ambiguous, or unreachable controls leave the corresponding activation unverified.

Checks that need review include PNG screenshots when available. Exit code `0` means all planned checks passed. Code `1` means at least one behavior check failed or could not be verified. Code `2` indicates an invalid plan or an execution error.
