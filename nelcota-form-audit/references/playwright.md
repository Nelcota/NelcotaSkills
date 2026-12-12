# Run the Form Audit in Chromium

The runner uses Node.js 26 and Playwright Chromium. Use the project's Playwright installation or set `PW_DIR` to the directory containing `node_modules/playwright`. Set `CHROMIUM_PATH` to use an existing Chromium executable.

From the repository root, run `npm ci` and `npx playwright install chromium`. For an installed skill, run the commands below from the directory that contains `SKILL.md`, drop the `nelcota-form-audit/` prefix, and set `PW_DIR` to a Playwright installation. Start the local registration example in one terminal.

```bash
node nelcota-form-audit/examples/site.mts
```

If port 4173 is in use, run `node nelcota-form-audit/examples/site.mts 0` and use the printed URL. In another terminal, audit both variants with the [same JSON plan](../examples/registration.json). The commands write the reports and screenshots to a temporary directory outside the checkout.

```bash
out="$(mktemp -d)"
node nelcota-form-audit/scripts/audit.mts "http://127.0.0.1:4173/" nelcota-form-audit/examples/registration.json "$out/form-correct"
node nelcota-form-audit/scripts/audit.mts "http://127.0.0.1:4173/?variant=broken" nelcota-form-audit/examples/registration.json "$out/form-broken"
```

The [registration fixture](../examples/registration.html) supports both variants. The broken variant clears its fields after a mocked HTTP 503 and accepts two submits while the first request is pending.

## Plan

The plan, each field, each invalid case, and each message object accept only the keys described below. Any other key, such as a misspelled option, is an invalid plan.

- `form` and `submit` select the form and its submit control. The submit and field selectors are scoped to the form.
- `endpoint` is the same-origin path of the registration POST. The runner fulfills it in Chromium and blocks other write requests in the test context. A blocked write after the activation fails the check. Writes blocked before the activation, such as page-load analytics, are reported without failing. Use a test page with synthetic values.
- `ignoreWrites` optionally lists URL prefixes, as same-origin paths or absolute HTTP URLs, for writes such as click analytics. A prefix matches the same URL or one that continues with `/` or `?`, so `/analytics` matches `/analytics/event` but not `/analytics-admin`. A prefix that covers the endpoint or its whole origin, such as `/` or `/api` for `/api/register`, is an invalid plan. The runner blocks the matching writes, excludes them from every check, and reports their total as `ignoredWrites`.
- `expectedJson` optionally specifies the top-level fields a JSON POST must contain. Each specified value is compared exactly, including any nested object or array. Other top-level fields are allowed. The report lists missing and mismatched field names and omits submitted values.
- `fields` lists the required text fields: `input` elements of type `text`, `search`, `tel`, `url`, `email`, `password`, or `number`, `textarea`, or `contenteditable` elements. Any other input type, such as a checkbox, radio, date, range, or file input, or a `select` or other element, leaves every scenario unmeasured with `unsupported-control` and its selector. Each field has a unique `selector`, a valid test `value`, and an `error` with a page-level `selector` and optional expected `text`. An optional `invalidCases` array adds isolated checks. Each `value` must be non-empty and differ from the field's valid `value`. Each case uses the field's default error or an explicit `error` object. The other fields should remain valid. A value the control refuses, such as text in a `type=number` input, leaves that scenario unmeasured with `value-not-accepted` and the control's selector, and the report omits the value. An invalid case for a number field must be numeric, such as a value outside `min` or `max`.
- A field error passes only when the message is visible, the control is in an invalid state, and the message is associated with the control. The invalid state is read from Chromium's accessibility tree, as assistive technologies receive it. Chromium exposes `aria-invalid="true"` and some native constraint failures, such as a malformed `type=email` value. It does not expose an empty `required` field as invalid, and `aria-invalid="false"` hides any native failure, so these controls fail the check. A state that cannot be read leaves the check unmeasured. Only two associations count: the control's `aria-describedby` references the message, or the control has `aria-invalid="true"` and its `aria-errormessage` references the message. A message inside the `<label>` or referenced through `aria-labelledby` does not count.
- `emptySubmitFields` defaults to all the field selectors in the plan. Set it to a subset when the product deliberately shows fewer errors on an empty submit.
- `serverError` and `success` specify message selectors and optional expected text. Provide `failureBody` and `successBody` when the app expects a particular JSON response. The responses use HTTP 503 and 200. The empty and isolated-field checks answer any unexpected POST with HTTP 422 and fail because a write was sent. By default, the 503 scenario also clicks submit again without refilling and verifies the successful response. Set `retryAfterError` to `false` when the flow intentionally offers no retry.
- `enterTarget` optionally selects the field or control that receives Enter while the first POST is held. Like the field selectors, it is scoped to the form. The runner otherwise chooses the last available single-line input listed in `fields`. Run separate plans for any additional Enter paths in scope.
- `timeoutMs` defaults to 2500, accepts integers from 100 to 30000, and controls how long the runner waits for controls, requests, and feedback. It also bounds each page read around a held or released response. `observationMs` defaults to 300, accepts integers from 100 to 10000, and bounds the repeated field checks after the server error and the extra-request checks before and after releasing the held response. Increase it for a known debounce, delayed state update, or retry.

This runner covers required text fields and submit flows that send the POST with `fetch` or `XMLHttpRequest` and render the response in the same page. A native form submission navigates away from the page and cannot render the mocked JSON. The runner reports its submission and duplicate checks as unmeasured with `native-submission-unsupported`. Any other navigation of the page after it loads, such as a redirect after a successful response or a GET form, reports them as unmeasured with `page-navigated`. Both reasons include the replaced `observedStatus`. Validation checks still fail when the form sends a write. For a form with only browser-native validation bubbles, verify the bubbles manually or use a plan for the form's inline messages. [WAI form notifications](https://www.w3.org/WAI/tutorials/forms/notifications/)

## Report

The runner prints JSON and saves `form-audit.json`. `coverage` counts passed, failed, unmeasured, and manual-review scenarios, and reports whether the follow-up retry was planned or executed. A missing or ambiguous form or field leaves the corresponding scenario unmeasured and reports the selector and match count. A message whose clipping cannot be verified reports `manual-review`. Inspect the screenshot to determine whether users can read it.

The empty and isolated-field checks record feedback and request counts. When invalid input disables submit, they still require the expected visible, associated feedback and zero write requests. The server-error check samples the preserved fields repeatedly after the response and omits their values from the JSON. The runner looks for new response feedback after releasing the mock, including a repeated message that is observed disappearing and reappearing. An unchanged visible message cannot confirm the response.

The network report uses the time of the actual trusted activation to distinguish POSTs seen before and after the action. Posts and blocked writes whose start cannot be tied to the browser trace are reported separately as `unattributed` and leave the submission checks unmeasured. Duplicate checks use separate runs for the second click and Enter. They record the input, POST counts while pending and after response release, and the outcome of the second activation. A natively disabled or hidden button blocks the click. A natively disabled Enter target, such as a field inside a disabled `fieldset`, blocks Enter and is reported as `disabled` with its selector. For a reachable `aria-disabled` button, the runner performs a real click and checks the network. Missing, ambiguous, or unreachable controls leave the corresponding activation unverified.

Checks that need review include PNG screenshots when available. Exit code `0` means all planned checks passed. Code `1` means at least one behavior check failed or could not be verified. Code `2` indicates an invalid plan or URL, or an execution error. It prints the reason on stderr and writes no report.
