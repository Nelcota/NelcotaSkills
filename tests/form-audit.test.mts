import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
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

async function runExample(t: TestContext, url: string, expectedCode: number): Promise<Audit> {
  const output = mkdtempSync(join(tmpdir(), "nelcota-form-audit-test-"));
  t.after(() => rmSync(output, { recursive: true, force: true }));

  const script = fileURLToPath(new URL("scripts/audit.mts", skill));
  const plan = fileURLToPath(new URL("examples/registration.json", skill));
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
  const variants = {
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
    "queued-retry": html
      .replace("let pending = false;", "let pending = false; let queued = false;")
      .replace("if (!broken && pending) return;", "if (pending) { queued = true; return; }")
      .replace("if (!broken) submit.disabled = true;", "")
      .replace("submit.disabled = false;", `submit.disabled = false;
        if (queued) { queued = false; setTimeout(() => form.requestSubmit(), 100); }`),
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
