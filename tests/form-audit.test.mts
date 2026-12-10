import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { createExampleServer } from "../nelcota-form-audit/examples/site.mts";
import type { auditForm } from "../nelcota-form-audit/scripts/form.mts";

type Audit = Awaited<ReturnType<typeof auditForm>>;
const skill = new URL("../nelcota-form-audit/", import.meta.url);

async function runExample(
  t: TestContext, url: string, expectedCode: number,
  timing?: { timeoutMs: number; observationMs: number },
): Promise<Audit> {
  const output = mkdtempSync(join(tmpdir(), "nelcota-form-audit-test-"));
  t.after(() => rmSync(output, { recursive: true, force: true }));

  const script = fileURLToPath(new URL("scripts/audit.mts", skill));
  const examplePlan = fileURLToPath(new URL("examples/registration.json", skill));
  const plan = timing ? join(output, "plan.json") : examplePlan;
  if (timing) writeFileSync(plan, JSON.stringify({ ...JSON.parse(readFileSync(examplePlan, "utf8")), ...timing }));
  const processResult = await new Promise<{ code: number | null; stdout: string; stderr: string }>(
    (resolve, reject) => {
      const child = spawn(process.execPath, [script, url, plan, output], { timeout: 30_000 });
      let stdout = "";
      let stderr = "";

      child.stdout.setEncoding("utf8").on("data", (chunk: string) => { stdout += chunk; });
      child.stderr.setEncoding("utf8").on("data", (chunk: string) => { stderr += chunk; });
      child.on("error", reject);
      child.on("close", (code) => resolve({ code, stdout, stderr }));
    },
  );

  assert.equal(processResult.code, expectedCode, processResult.stderr);
  assert.equal(processResult.stderr, "");
  const report: Audit = JSON.parse(processResult.stdout);
  assert.deepEqual(JSON.parse(readFileSync(join(output, "form-audit.json"), "utf8")), report);

  return report;
}

function assertValidation({ checks }: Audit) {
  const empty = checks.find(({ check }) => check === "empty-submit");
  assert.equal(empty?.passed, true);
  assert.equal(empty.evidence.posts, 0);

  const fields = checks.filter(({ check }) => check === "field-message");
  assert.equal(fields.length, 2);
  assert.ok(fields.every(({ passed, evidence }) => passed && evidence.posts === 0));
  assert.deepEqual(fields.map(({ evidence }) => evidence.feedback), [
    {
      field: "#name", message: "#name-error", visible: true, textMatches: true,
      invalid: true, associated: true, passed: true,
    },
    {
      field: "#email", message: "#email-error", visible: true, textMatches: true,
      invalid: true, associated: true, passed: true,
    },
  ]);
}

test("registration form audit in Chromium", async (t) => {
  const server = createExampleServer();
  let actualPosts = 0;
  server.on("request", ({ method }) => {
    if (method === "POST") actualPosts++;
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())));

  const address = server.address();
  assert.ok(address && typeof address === "object");
  const url = `http://127.0.0.1:${address.port}/`;

  await t.test("correct variant validates both fields, preserves values and sends one POST", async (t) => {
    const report = await runExample(t, url, 0);
    assert.equal(report.passed, true);
    assertValidation(report);

    const recovery = report.checks.find(({ check }) => check === "preserve-on-error");
    assert.equal(recovery?.evidence.errorShown, true);
    assert.deepEqual(recovery.evidence.fields, [
      { field: "#name", preserved: true },
      { field: "#email", preserved: true },
    ]);

    const duplicate = report.checks.find(({ check }) => check === "duplicate-submit");
    assert.equal(duplicate?.evidence.secondAttempt, "disabled");
    assert.equal(duplicate.evidence.secondClick, false);
    assert.equal(duplicate.evidence.pendingPosts, 1);
    assert.equal(duplicate.evidence.successShown, true);
  });

  await t.test("broken variant loses both values and issues two pending POSTs", async (t) => {
    const report = await runExample(t, `${url}?variant=broken`, 1);
    assert.equal(report.passed, false);
    assertValidation(report);

    const failures = report.checks.filter(({ passed }) => !passed);
    assert.deepEqual(failures.map(({ check }) => check), ["preserve-on-error", "duplicate-submit"]);
    assert.ok(failures.every(({ screenshot }) => screenshot && existsSync(screenshot)));

    const [recovery, duplicate] = failures;
    assert.equal(recovery?.evidence.errorShown, true);
    assert.deepEqual(recovery.evidence.fields, [
      { field: "#name", preserved: false },
      { field: "#email", preserved: false },
    ]);
    assert.equal(duplicate?.evidence.pendingPosts, 2);
    assert.equal(duplicate.evidence.successShown, true);
  });

  assert.equal(actualPosts, 0);
});

test("form audit regressions in Chromium", async (t) => {
  const html = readFileSync(new URL("examples/registration.html", skill), "utf8");
  const transparentEmail = '<p id="email-error" class="field-error" hidden>Enter a valid email address.</p>';
  const errorText = "The service is temporarily unavailable. Try again.";
  const successText = "Account created.";
  const prefilled = html
    .replace('id="server-error" role="alert"></p>', `id="server-error" role="alert">${errorText}</p>`)
    .replace('id="success" role="status"></p>', `id="success" role="status">${successText}</p>`);
  const variants = {
    "incomplete-json": html.replace(
      "JSON.stringify(Object.fromEntries(new FormData(form)))",
      'JSON.stringify({email:"incorrect@example.test", extra:true})',
    ),
    "transparent-messages": html
      .replace(".field-error { margin-block:", "#name-error { opacity: 0; } .field-error { margin-block:")
      .replace(transparentEmail, `<div style="opacity: 0">${transparentEmail}</div>`),
    "disabled-submit": html
      .replace('id="register">', 'id="register" disabled>')
      .replace("let pending = false;", `let pending = false;
        form.addEventListener("input", () => { submit.disabled = !form.matches(":valid"); });`),
    "offscreen-button": html
      .replace("if (!broken) submit.disabled = true;", 'if (broken) submit.style.marginTop = "150vh";')
      .replace("if (broken) form.reset();", ""),
    "disabled-with-feedback": html
      .replace("let pending = false;", `let pending = false;
        const syncSubmit = () => { submit.disabled = !form.checkValidity(); };
        form.addEventListener("input", syncSubmit);`)
      .replace('form.addEventListener("submit"', 'syncSubmit(); form.addEventListener("submit"'),
    "queued-retry": html
      .replace("let pending = false;", "let pending = false; let queued = false;")
      .replace("if (!broken && pending) return;", "if (pending) { queued = true; return; }")
      .replace("if (!broken) submit.disabled = true;", "")
      .replace("submit.disabled = false;", `submit.disabled = false;
        if (queued) { queued = false; setTimeout(() => form.requestSubmit(), 100); }`),
    "stale-responses": prefilled
      .replace('serverError.textContent = "";', "")
      .replace('success.textContent = "";', "")
      .replace(`serverError.textContent = "${errorText}";`, "")
      .replace(`success.textContent = "${successText}";`, ""),
    "fresh-responses": prefilled,
    "clipped-errors": html.replace("</style>", `
      #name-error { clip-path: inset(50%); }
      #email-error { clip-path: circle(0px); }
    </style>`),
    "aria-disabled": html
      .replace("if (!broken) submit.disabled = true;", 'submit.setAttribute("aria-disabled", "true");')
      .replace("submit.disabled = false;", 'submit.removeAttribute("aria-disabled");')
      .replace("if (broken) form.reset();", ""),
    "delayed-validation": html.replace("() => showFieldError(field, true)",
      "() => setTimeout(() => showFieldError(field, true), 350)"),
  };
  const fixtures = new Map(Object.entries(variants));
  const server = createServer((request, response) => {
    const path = new URL(request.url ?? "/", "http://localhost").pathname.slice(1);
    const fixture = fixtures.get(path);

    if (request.method !== "GET" || !fixture) {
      response.writeHead(404).end();
      return;
    }

    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(fixture);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())));

  const address = server.address();
  assert.ok(address && typeof address === "object");
  const origin = `http://127.0.0.1:${address.port}`;
  const timing = { timeoutMs: 1500, observationMs: 100 };

  await t.test("checks JSON fields without exposing submitted values", async (t) => {
    const report = await runExample(t, `${origin}/incomplete-json`, 1, timing);
    const failures = report.checks.filter(({ passed }) => !passed);
    assert.deepEqual(failures.map(({ check }) => check), ["preserve-on-error", "duplicate-submit"]);
    assert.ok(failures.every(({ evidence }) => evidence.posts === 1));
    for (const failure of failures) {
      assert.deepEqual(failure.evidence.jsonChecks, [{ passed: false, missing: ["name"], mismatched: ["email"] }]);
    }
    assert.doesNotMatch(JSON.stringify(report), /incorrect@example\.test/);
  });

  await t.test("rejects stale feedback and accepts the same message when it reappears after the response", async (t) => {
    const stale = await runExample(t, `${origin}/stale-responses`, 1, timing);
    const recovery = stale.checks.find(({ check }) => check === "preserve-on-error");
    const duplicate = stale.checks.find(({ check }) => check === "duplicate-submit");
    assert.equal(recovery?.evidence.errorShown, false);
    assert.equal(duplicate?.evidence.successShown, false);
    assert.deepEqual(recovery?.evidence.response, { delivered: true, shown: false, visibility: "visible" });
    assert.deepEqual(duplicate?.evidence.response, { delivered: true, shown: false, visibility: "visible" });
    assert.equal((await runExample(t, `${origin}/fresh-responses`, 0, timing)).passed, true);
  });

  await t.test("rejects fully inset errors and flags other clipping for visual review", async (t) => {
    const { checks } = await runExample(t, `${origin}/clipped-errors`, 1, timing);
    assert.equal(checks.find(({ check }) => check === "empty-submit")?.passed, false);
    const [inset, circle] = checks.filter(({ check }) => check === "field-message");
    assert.equal(inset?.passed, false);
    assert.equal(circle?.passed, false);
    assert.equal((inset?.evidence.feedback as { visible: boolean }).visible, false);
    assert.equal((circle?.evidence.feedback as { visibility: string }).visibility, "manual-review");
  });

  await t.test("uses a real second click with aria-disabled and reports whether it sent a POST", async (t) => {
    for (const [query, code, pendingPosts] of [["", 0, 1], ["?variant=broken", 1, 2]] as const) {
      const { checks } = await runExample(t, `${origin}/aria-disabled${query}`, code, timing);
      const duplicate = checks.find(({ check }) => check === "duplicate-submit");
      assert.equal(duplicate?.evidence.secondAttempt, "clicked");
      assert.equal(duplicate?.evidence.pendingPosts, pendingPosts);
      assert.equal(duplicate?.passed, pendingPosts === 1);
    }
  });

  await t.test("waits for delayed feedback on an empty form independently of the request observation window", async (t) => {
    const { checks } = await runExample(t, `${origin}/delayed-validation`, 0, timing);
    const empty = checks.find(({ check }) => check === "empty-submit");
    assert.equal(empty?.passed, true);
    assert.equal(empty.evidence.posts, 0);
  });

  await t.test("fails transparent messages on both the element and its ancestor", async (t) => {
    const { checks } = await runExample(t, `${origin}/transparent-messages`, 1);
    assert.equal(checks.find(({ check }) => check === "empty-submit")?.passed, false);

    const fields = checks.filter(({ check }) => check === "field-message");
    assert.equal(fields.length, 2);
    for (const { passed, evidence } of fields) {
      assert.equal(passed, false);
      assert.equal(evidence.posts, 0);
      assert.ok(evidence.feedback && typeof evidence.feedback === "object" &&
        "visible" in evidence.feedback);
      assert.equal(evidence.feedback.visible, false);
    }
  });

  await t.test("reports a disabled empty submit and completes the valid-input checks", async (t) => {
    const { checks } = await runExample(t, `${origin}/disabled-submit`, 1);
    const empty = checks.find(({ check }) => check === "empty-submit");

    assert.equal(empty?.passed, false);
    assert.equal(empty.evidence.submitAttempt, "disabled");
    assert.equal(empty.evidence.posts, 0);
    assert.equal(checks.find(({ check }) => check === "preserve-on-error")?.passed, true);
    assert.equal(checks.find(({ check }) => check === "duplicate-submit")?.passed, true);
  });

  await t.test("verifies visible field feedback while invalid input disables submit", async (t) => {
    const { checks } = await runExample(t, `${origin}/disabled-with-feedback`, 0);
    const fields = checks.filter(({ check }) => check === "field-message");
    assert.deepEqual(fields.map(({ passed, evidence }) => [passed, evidence.submitAttempt, evidence.posts]), [
      [true, "disabled", 0], [true, "disabled", 0],
    ]);
  });

  await t.test("scrolls to the second submit and detects the duplicate POST", async (t) => {
    const { checks } = await runExample(t, `${origin}/offscreen-button?variant=broken`, 1);
    const duplicate = checks.find(({ check }) => check === "duplicate-submit");

    assert.equal(duplicate?.passed, false);
    assert.equal(duplicate.evidence.secondAttempt, "clicked");
    assert.equal(duplicate.evidence.pendingPosts, 2);
  });

  await t.test("detects a queued duplicate after the first response", async (t) => {
    const { checks } = await runExample(t, `${origin}/queued-retry`, 1);
    const duplicate = checks.find(({ check }) => check === "duplicate-submit");

    assert.equal(duplicate?.passed, false);
    assert.equal(duplicate.evidence.secondAttempt, "clicked");
    assert.equal(duplicate.evidence.pendingPosts, 1);
    assert.equal(duplicate.evidence.posts, 2);
  });
});
