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
import { coversUrl, resolveIgnoreWrites } from "../nelcota-form-audit/scripts/plan.mts";
import {
  duplicateSubmissionStatus, preservationStatus, retryStatus,
} from "../nelcota-form-audit/scripts/scenario-outcomes.mts";

type Audit = Awaited<ReturnType<typeof auditForm>>;
const skill = new URL("../nelcota-form-audit/", import.meta.url);

async function runExample(
  t: TestContext, url: string, expectedCode: number,
  overrides?: Record<string, unknown>,
): Promise<Audit> {
  const output = mkdtempSync(join(tmpdir(), "nelcota-form-audit-test-"));
  t.after(() => rmSync(output, { recursive: true, force: true }));

  const script = fileURLToPath(new URL("scripts/audit.mts", skill));
  const examplePlan = fileURLToPath(new URL("examples/registration.json", skill));
  const plan = overrides ? join(output, "plan.json") : examplePlan;
  if (overrides) writeFileSync(plan, JSON.stringify({ ...JSON.parse(readFileSync(examplePlan, "utf8")), ...overrides }));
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

test("confirmed duplicate and blocked writes take precedence over missing retry feedback", () => {
  const traffic = {
    beforeActivation: { posts: 1 }, afterActivation: { blockedWrites: 0 }, unattributed: { posts: 0, blockedWrites: 0 },
  };
  const retry = {
    submitAttempt: "clicked", time: 1, requests: { posts: 2, blockedWrites: 0 }, traffic,
    response: { delivered: false, shown: false, visibility: "hidden" },
  } as const;
  assert.equal(retryStatus(retry, 1), "failed");
  const single = { ...retry, requests: { posts: 1, blockedWrites: 0 } };
  assert.equal(retryStatus(single, 1), "unmeasured");
  assert.equal(retryStatus({
    ...single, requests: { posts: 1, blockedWrites: 1 },
    traffic: { ...traffic, afterActivation: { blockedWrites: 1 } },
    response: { delivered: true, shown: false, visibility: "manual-review" },
  }, 1), "failed");
});

test("an observed duplicate write fails even when feedback cannot be measured", () => {
  const observation = {
    submitAttempt: "clicked",
    time: 0,
    requests: { posts: 1, blockedWrites: 0 },
    traffic: {
      beforeActivation: { posts: 0 }, afterActivation: { blockedWrites: 0 }, unattributed: { posts: 0, blockedWrites: 0 },
    },
    response: { delivered: false, shown: false, visibility: "hidden" },
  } as const;

  assert.equal(duplicateSubmissionStatus(observation, true, true, 1), "unmeasured");
  assert.equal(duplicateSubmissionStatus({
    ...observation, requests: { ...observation.requests, posts: 2 },
  }, true, true, 1), "failed");
});

test("a blocked write without a browser start time leaves submission checks unmeasured", { timeout: 10_000 }, () => {
  const traffic = {
    beforeActivation: { posts: 0 }, afterActivation: { blockedWrites: 0 }, unattributed: { posts: 0, blockedWrites: 1 },
  };
  const observation = {
    submitAttempt: "clicked", time: 0, requests: { posts: 1, blockedWrites: 1 }, traffic,
    response: { delivered: true, shown: true, visibility: "visible" },
  } as const;

  assert.equal(preservationStatus(observation, true), "unmeasured");
  assert.equal(duplicateSubmissionStatus(observation, true, true, 1), "unmeasured");
  assert.equal(retryStatus({ ...observation, traffic: { ...traffic, beforeActivation: { posts: 1 } } }, 1), "unmeasured");
  const attributed = { ...traffic, unattributed: { posts: 0, blockedWrites: 0 } };
  assert.equal(preservationStatus({ ...observation, traffic: attributed }, true), "passed");
});

test("ignoreWrites matches at URL boundaries and cannot cover the endpoint or its origin", { timeout: 10_000 }, () => {
  assert.equal(coversUrl("http://a.test/analytics", "http://a.test/analytics"), true);
  assert.equal(coversUrl("http://a.test/analytics", "http://a.test/analytics/event?x=1"), true);
  assert.equal(coversUrl("http://a.test/analytics", "http://a.test/analytics?x=1"), true);
  assert.equal(coversUrl("http://a.test/analytics", "http://a.test/analytics-admin"), false);
  assert.equal(coversUrl("http://a.test/analytics/", "http://a.test/analytics/event"), true);

  const page = new URL("http://127.0.0.1:4173/form");
  const plan = { endpoint: "/api/register" };
  for (const prefix of ["/", "/api", "/api/register", "http://127.0.0.1:4173", "http://127.0.0.1:4173/api/"]) {
    assert.throws(() => resolveIgnoreWrites({ ...plan, ignoreWrites: [prefix] }, page), /covers the endpoint/, prefix);
  }
  assert.deepEqual(resolveIgnoreWrites({ ...plan, ignoreWrites: ["/api/registered", "https://stats.test"] }, page),
    ["http://127.0.0.1:4173/api/registered", "https://stats.test/"]);
});

test("the CLI exits with code 2 for an invalid plan or URL before launching a browser", { timeout: 60_000 }, async (t) => {
  const output = mkdtempSync(join(tmpdir(), "nelcota-form-audit-plan-"));
  t.after(() => rmSync(output, { recursive: true, force: true }));
  const script = fileURLToPath(new URL("scripts/audit.mts", skill));
  const base = JSON.parse(readFileSync(new URL("examples/registration.json", skill), "utf8"));
  const cases: [string, Record<string, unknown>, RegExp][] = [
    ["timeout below range", { timeoutMs: 99 }, /timeoutMs must be 100 to 30000/],
    ["observation above range", { observationMs: 10_001 }, /observationMs must be 100 to 10000/],
    ["fractional timeout", { timeoutMs: 1000.5 }, /timeoutMs/],
    ["cross-origin endpoint", { endpoint: "https://api.test/register" }, /same-origin endpoint path/],
    ["unknown empty field", { emptySubmitFields: ["#missing"] }, /emptySubmitFields/],
    ["empty Enter target", { enterTarget: " " }, /enterTarget/],
    ["non-boolean retry", { retryAfterError: "no" }, /retryAfterError/],
    ["empty expected JSON", { expectedJson: {} }, /expectedJson/],
    ["root ignore prefix", { ignoreWrites: ["/"] }, /covers the endpoint/],
    ["parent ignore prefix", { ignoreWrites: ["/api"] }, /covers the endpoint/],
    ["same-origin absolute ignore prefix", { ignoreWrites: ["http://127.0.0.1:9/"] }, /covers the endpoint/],
    ["relative ignore prefix", { ignoreWrites: ["analytics"] }, /ignoreWrites must list/],
    ["misspelled root key", { retryAfterErorr: false }, /Unknown key "retryAfterErorr" in the plan/],
    ["misspelled field key", { fields: [{ ...base.fields[0], invalidcases: [] }] }, /Unknown key "invalidcases" in Field 1/],
    ["misspelled invalid case key", { fields: [{ ...base.fields[0], invalidCases: [{ value: "x", eror: {} }] }] },
      /Unknown key "eror" in Field 1 invalid case 1/],
    ["misspelled message key", { serverError: { selector: "#server-error", txt: "Try again." } },
      /Unknown key "txt" in serverError/],
    ["misspelled field error key", { fields: [{ ...base.fields[0], error: { selector: "#name-error", texts: "x" } }] },
      /Unknown key "texts" in Field 1 error/],
  ];
  const run = (url: string, plan: string) => new Promise<{ code: number | null; stdout: string; stderr: string }>(
    (resolve, reject) => {
      const child = spawn(process.execPath, [script, url, plan, join(output, "out")], { timeout: 30_000 });
      let stdout = "";
      let stderr = "";
      child.stdout.setEncoding("utf8").on("data", (chunk: string) => { stdout += chunk; });
      child.stderr.setEncoding("utf8").on("data", (chunk: string) => { stderr += chunk; });
      child.on("error", reject);
      child.on("close", (code) => resolve({ code, stdout, stderr }));
    },
  );

  for (const [name, overrides, message] of cases) {
    const plan = join(output, "plan.json");
    writeFileSync(plan, JSON.stringify({ ...base, ...overrides }));
    const result = await run("http://127.0.0.1:9/", plan);
    assert.equal(result.code, 2, name);
    assert.match(result.stderr, message, name);
    assert.equal(result.stdout, "", name);
  }
  const plan = join(output, "plan.json");
  writeFileSync(plan, JSON.stringify(base));
  assert.equal((await run("ftp://127.0.0.1/", plan)).code, 2);
  assert.equal(existsSync(join(output, "out", "form-audit.json")), false);
});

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
    assert.equal(report.checks.find(({ check }) => check === "duplicate-submit-enter")?.evidence.secondAttempt, "pressed");
    assert.equal(report.coverage.retryAfterError, "passed");
    assert.equal(report.coverage.status, "measured");
  });

  await t.test("broken variant loses both values and issues two pending POSTs", async (t) => {
    const report = await runExample(t, `${url}?variant=broken`, 1);
    assert.equal(report.passed, false);
    assertValidation(report);

    const failures = report.checks.filter(({ passed }) => !passed);
    assert.deepEqual(failures.map(({ check }) => check), ["preserve-on-error", "duplicate-submit", "duplicate-submit-enter"]);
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
  const planFields = JSON.parse(readFileSync(new URL("examples/registration.json", skill), "utf8")).fields as
    { selector: string; value: string; error: { selector: string; text: string } }[];
  const variants = {
    "incomplete-json": html.replace(
      "JSON.stringify(Object.fromEntries(new FormData(form)))",
      'JSON.stringify({email:"incorrect@example.test", extra:true})',
    ),
    "transparent-messages": html
      .replace("</style>", "#name-error { opacity: 0; }</style>")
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
    "pre-click-post": html
      .replace('form.addEventListener("submit", async (event) => {', `
        form.addEventListener("submit", event => event.preventDefault());
        form.addEventListener("input", async (event) => {
          if ([...form.elements].some(control => control.validity && !control.validity.valid)) return;
      `)
      .replace("if (!broken) submit.disabled = true;", ""),
    "late-reset": html.replace("if (broken) form.reset();", "setTimeout(() => form.reset(), 140);"),
    "retry-blocked": html.replace("submit.disabled = false;", "submit.disabled = Boolean(serverError.textContent);"),
    "keyboard-duplicate": html.replace("</script>", `
      form.elements.email.addEventListener("keydown", event => {
        if (event.key !== "Enter" || !pending) return;
        event.preventDefault();
        fetch(form.action, {
          method: "POST",
          headers: {"Content-Type":"application/json"},
          body: JSON.stringify(Object.fromEntries(new FormData(form))),
        });
      });
      </script>`),
    "empty-only-one": html.replace("() => showFieldError(field, true)",
      '() => { if (field.id !== "email" || form.elements.name.value) showFieldError(field, true); }'),
    "unrelated-error": html.replace("() => showFieldError(field, true)", `
      () => {
        showFieldError(field, true);
        if (field.id === "email") showFieldError(form.elements.name, true);
      }`),
    "accepts-bad-email": html.replace('type="email"', 'type="text"'),
    "ambiguously-linked-error": html
      .replace('<p id="email-error"', '<p data-visible-error id="email-error"')
      .replace("</script>", `
        form.elements.email.addEventListener("invalid", () => {
          if (form.querySelector("[data-decoy]")) return;
          const decoy = document.createElement("span");
          decoy.id = "email-error";
          decoy.dataset.decoy = "true";
          decoy.hidden = true;
          form.prepend(decoy);
        });
        </script>`),
    "overflow-clipped-error": html.replace(transparentEmail,
      `<div style="height:0;overflow:hidden">${transparentEmail}</div>`),
    "message-reappears": html
      .replace('id="server-error" role="alert"></p>', `id="server-error" role="alert">${errorText}</p>`)
      .replace('serverError.textContent = "";', "")
      .replace(`serverError.textContent = "${errorText}";`, `
        serverError.hidden = true;
        setTimeout(() => { serverError.hidden = false; }, 100);
      `),
    "ambiguous-field": html.replace(/<input\s+id="email"/, '<input id="email" hidden>$&'),
    "native-submit": html.replace('form.addEventListener("submit", async', 'if (false) form.addEventListener("submit", async'),
    "page-load-beacon": html.replace("</script>", 'navigator.sendBeacon("/analytics", "pageview");</script>'),
    // A widget frame, such as a payment or captcha widget, that keeps posting in its own frame.
    "frame-post": html.replace("</script>", `
      let widget = 0;
      setInterval(() => {
        const name = "widget-" + widget++;
        const frame = document.createElement("iframe");
        frame.name = name;
        frame.hidden = true;
        document.body.append(frame);
        setTimeout(() => frame.remove(), 1000);
        const post = document.createElement("form");
        post.method = "post";
        post.action = "/widget";
        post.target = name;
        document.body.append(post);
        post.submit();
        post.remove();
      }, 150);
      </script>`),
    "click-analytics": html.replace("event.preventDefault();",
      'event.preventDefault(); navigator.sendBeacon("/analytics", "submit");'),
    "disabled-fieldset": html
      .replace('action="/api/register">', 'action="/api/register"><fieldset id="fields">')
      .replace("</form>", "</fieldset></form>")
      // Disable after fetch reads the FormData, because disabled controls are not submitted.
      .replace("if (!broken) submit.disabled = true;", "queueMicrotask(() => { form.elements.fields.disabled = true; });")
      .replace("submit.disabled = false;", "form.elements.fields.disabled = false;"),
    "unsupported-controls": html.replace('<button type="submit"',
      '<input type="checkbox" id="terms" name="terms"><select id="plan" name="plan"><option>pro</option></select>' +
      '<input type="date" id="birth" name="birth">$&'),
    "correct": html,
    "native-invalid-only": html.replaceAll('aria-invalid="false"', "")
      .replace('field.setAttribute("aria-invalid", String(shown));', ""),
    "aria-invalid-false": html.replace('field.setAttribute("aria-invalid", String(shown));', ""),
    "redirect-success": html.replace('success.textContent = "Account created.";', 'location.assign("/done");'),
    "done": "<!doctype html><title>Done</title><p>Welcome</p>",
    "analytics-admin": html.replace("event.preventDefault();",
      'event.preventDefault(); navigator.sendBeacon("/analytics-admin", "submit");'),
    "contenteditable": html.replace('<button type="submit"',
      '<div id="bio" contenteditable="true" aria-invalid="false"></div><p id="bio-error" hidden>Add a bio.</p>$&'),
    "xhr": html.replace(/const response = await fetch\([\s\S]*?throw new Error\("Registration failed"\);/, `
      await new Promise((resolve, reject) => {
        const request = new XMLHttpRequest();
        request.open("POST", form.action);
        request.setRequestHeader("Content-Type", "application/json");
        request.onload = () => request.status < 300 ? resolve() : reject();
        request.onerror = reject;
        request.send(JSON.stringify(Object.fromEntries(new FormData(form))));
      });`),
    "number-field": html
      .replace('<button type="submit"', '<label for="age">Age</label>' +
        '<input id="age" name="age" type="number" min="18" max="120" required aria-invalid="false" data-error="age-error">' +
        '<p id="age-error" class="field-error" hidden>Enter your age.</p>$&')
      .replace("</script>", `
        form.elements.age.addEventListener("invalid", () => {
          document.getElementById("age-error").textContent = form.elements.age.validity.valueMissing
            ? "Enter your age." : "Enter an age from 18 to 120.";
        });
        </script>`),
    "notes-textarea": html.replace('<button type="submit"', '<textarea id="notes" name="notes"></textarea>$&'),
    // The screen-reader-only pattern that moves text before the start of the page.
    "offscreen-error": html.replace("</style>", "#name-error { position: absolute; left: -10000px; }</style>"),
    // A modal dialog renders in the top layer, outside the clipping card that contains it in the DOM.
    "dialog-in-clipped-card": html
      .replace("<main>", '<div style="overflow: hidden; height: 0"><dialog id="modal"><main>')
      .replace("</main>", "</main></dialog></div>")
      .replace("<script>", '<script>document.getElementById("modal").showModal();'),
    // A fixed box escapes the overflow clipping of a static ancestor.
    "fixed-in-clipped-wrapper": html
      .replace("<main>", '<div style="overflow: hidden; height: 0"><main style="position: fixed; inset: 0; overflow: auto">')
      .replace("</main>", "</main></div>"),
    // Clicking submit scrolls the panel and moves the response messages above its top, where scrolling reaches them.
    "scrolled-panel": html
      .replace("<main>", '<main style="height: 60vh; overflow: auto">')
      .replace('<p id="server-error" role="alert"></p>\n        <p id="success" role="status"></p>', "")
      .replace('<label for="name">', '<p id="server-error" role="alert"></p><p id="success" role="status"></p>$&')
      .replace('<button type="submit"', '<div style="height: 300vh"></div>$&'),
    // A display: contents wrapper generates no box, so its overflow clips nothing.
    "contents-wrapper": html.replace(transparentEmail,
      `<div style="display: contents; overflow: hidden">${transparentEmail}</div>`),
    // The author writes the message in normal case and the style displays it in capitals.
    "uppercase-errors": html.replace("</style>", ".field-error, [role=alert] { text-transform: uppercase; }</style>"),
    // The response messages sit below the fold, after a tall block following the submit button.
    "below-fold": html.replace('<p id="server-error"', '<div style="height: 300vh"></div>$&'),
    // An app shell: the page cannot scroll and the main panel is the scroll container.
    "app-shell": html
      .replace("</style>", `html, body { height: 100%; overflow: hidden; }
        main { height: calc(100% - 6rem); overflow: auto; }</style>`)
      .replace('<p id="server-error"', '<div style="height: 300vh"></div>$&'),
    // The off-screen pattern inside the app shell's scroll container.
    "app-shell-offscreen-error": html
      .replace("</style>", `html, body { height: 100%; overflow: hidden; }
        main { position: relative; height: calc(100% - 6rem); overflow: auto; }
        #name-error { position: absolute; left: -10000px; }</style>`),
    // The planned text sits in a span the user cannot see, next to different visible text.
    "hidden-span-error": html.replace('<p id="name-error" class="field-error" hidden>Enter your name.</p>',
      '<p id="name-error" class="field-error" hidden><span style="display: none">Enter your name.</span>' +
      "<span>Name is missing.</span></p>"),
    // A chat or log panel that starts scrolled to its end, with the response messages at the top of its content.
    "column-reverse-log": html.replace('<p id="server-error" role="alert"></p>\n        <p id="success" role="status"></p>',
      '<div style="display: flex; flex-direction: column-reverse; height: 3rem; overflow: auto">' +
      '<div style="flex: none; height: 300px"></div><p id="server-error" role="alert"></p><p id="success" role="status"></p></div>'),
    // A toast fixed above the top of the viewport on a page that the submit click scrolls down.
    "fixed-toast-above-page": html
      .replace("</style>", "#success { position: fixed; top: -100px; left: 0; }</style>")
      .replace('<button type="submit"', '<div style="height: 300vh"></div>$&'),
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

  await t.test("separates an automatic POST before the first click from submission requests", async (t) => {
    const report = await runExample(t, `${origin}/pre-click-post`, 1, { ...timing, timeoutMs: 500 });
    const networkChecks = report.checks.filter(({ check }) =>
      check === "preserve-on-error" || check.startsWith("duplicate-submit"));
    assert.equal(networkChecks.length, 3);
    for (const { status, evidence } of networkChecks) {
      assert.equal(status, "failed");
      assert.equal(evidence.submitAttempt, "clicked");
      assert.deepEqual(evidence.network, {
        beforeActivation: { posts: 1, blockedWrites: 0 },
        afterActivation: { posts: 0, blockedWrites: 0 },
        unattributed: { posts: 0, blockedWrites: 0 },
        ...("pendingPosts" in evidence && {
          beforeSecondAttemptPosts: 1, postsSinceSecondActivation: null, afterResponseReleasePosts: 0,
          observationWindowMs: 100,
        }),
      });
    }
  });

  await t.test("detects late data loss and checks that a preserved form can actually retry", async (t) => {
    const delayed = await runExample(t, `${origin}/late-reset`, 1, { ...timing, observationMs: 300 });
    const loss = delayed.checks.find(({ check }) => check === "preserve-on-error");
    assert.equal(loss?.evidence.errorShown, true);
    assert.deepEqual(loss.evidence.fields, [
      { field: "#name", preserved: false }, { field: "#email", preserved: false },
    ]);
    assert.equal(delayed.coverage.retryAfterError, "not-executed");
    const blocked = await runExample(t, `${origin}/retry-blocked`, 1, timing);
    const recovery = blocked.checks.find(({ check }) => check === "preserve-on-error");
    assert.deepEqual(recovery?.evidence.fields, [
      { field: "#name", preserved: true }, { field: "#email", preserved: true },
    ]);
    assert.equal(blocked.coverage.retryAfterError, "failed");
  });

  await t.test("checks Enter separately when a disabled button blocks the second click", async (t) => {
    const report = await runExample(t, `${origin}/keyboard-duplicate`, 1, { ...timing, enterTarget: "#email" });
    const click = report.checks.find(({ check }) => check === "duplicate-submit");
    const enter = report.checks.find(({ check }) => check === "duplicate-submit-enter");
    assert.equal(click?.passed, true);
    assert.equal(click.evidence.secondAttempt, "disabled");
    assert.equal(enter?.passed, false);
    assert.equal(enter.evidence.secondAttempt, "pressed");
    assert.equal(enter.evidence.enterTarget, "#email");
    assert.equal(enter.evidence.pendingPosts, 2);
  });

  await t.test("checks the configured empty errors, unrelated field state and malformed values", async (t) => {
    const overrides = { ...timing, timeoutMs: 500 };
    const all = await runExample(t, `${origin}/empty-only-one`, 1, overrides);
    assert.equal(all.checks.find(({ check }) => check === "empty-submit")?.passed, false);
    const configured = await runExample(t, `${origin}/empty-only-one`, 0, { ...overrides, emptySubmitFields: ["#name"] });
    assert.equal(configured.checks.find(({ check }) => check === "empty-submit")?.passed, true);
    const unrelated = await runExample(t, `${origin}/unrelated-error`, 1, overrides);
    assert.deepEqual(unrelated.checks.find(({ field }) => field === "#email")?.evidence.unrelatedErrors, ["#name"]);
    const malformed = await runExample(t, `${origin}/accepts-bad-email`, 1, {
      ...overrides,
      fields: planFields.map((field) => field.selector === "#email"
        ? { ...field, invalidCases: [{ value: "malformed-synthetic-value" }] } : field),
    });
    const check = malformed.checks.find(({ invalidCase }) => invalidCase === 1);
    assert.equal(check?.status, "failed");
    assert.equal(check.evidence.posts, 1);
    assert.doesNotMatch(JSON.stringify(malformed), /malformed-synthetic-value/);
  });

  await t.test("verifies the actual ARIA reference and rejects text clipped by overflow", async (t) => {
    const overrides = { ...timing, timeoutMs: 450 };
    const wrongLink = await runExample(t, `${origin}/ambiguously-linked-error`, 1, {
      ...overrides,
      fields: planFields.map((field) => field.selector === "#email"
        ? { ...field, error: { ...field.error, selector: "[data-visible-error]" } } : field),
    });
    const clipped = await runExample(t, `${origin}/overflow-clipped-error`, 1, overrides);
    const linkFeedback = wrongLink.checks.find(({ field }) => field === "#email")?.evidence.feedback;
    const clipFeedback = clipped.checks.find(({ field }) => field === "#email")?.evidence.feedback;
    assert.partialDeepStrictEqual(linkFeedback, { visible: true, associated: false, passed: false });
    assert.partialDeepStrictEqual(clipFeedback, { visible: false, passed: false });
  });

  await t.test("recognizes a visibility transition when the server repeats the same message", async (t) => {
    const report = await runExample(t, `${origin}/message-reappears`, 0, timing);
    assert.deepEqual(report.checks.find(({ check }) => check === "preserve-on-error")?.evidence.response,
      { delivered: true, shown: true, visibility: "visible", changed: true });
  });

  await t.test("writes coverage and selector diagnostics when an ambiguous field blocks measurement", async (t) => {
    const report = await runExample(t, `${origin}/ambiguous-field`, 1, timing);
    assert.equal(report.coverage.status, "partial");
    assert.equal(report.coverage.unmeasured, report.coverage.planned);
    assert.equal(report.coverage.retryAfterError, "not-executed");
    assert.ok(report.checks.every(({ evidence, screenshot }) => evidence.reason === "form-or-field-unavailable" &&
      screenshot && existsSync(screenshot)));
    assert.equal(report.checks[0]?.evidence.reason, "form-or-field-unavailable");
    assert.deepEqual(report.checks[0]?.evidence.unavailable, [{ selector: "#email", matches: 2 }]);
  });

  await t.test("checks JSON fields without exposing submitted values", async (t) => {
    const report = await runExample(t, `${origin}/incomplete-json`, 1, timing);
    const failures = report.checks.filter(({ passed }) => !passed);
    assert.deepEqual(failures.map(({ check }) => check), ["preserve-on-error", "duplicate-submit", "duplicate-submit-enter"]);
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
    assert.deepEqual(recovery?.evidence.response, { delivered: true, shown: false, visibility: "visible", changed: false });
    assert.deepEqual(duplicate?.evidence.response, { delivered: true, shown: false, visibility: "visible", changed: false });
    assert.equal((await runExample(t, `${origin}/fresh-responses`, 0, timing)).passed, true);
  });

  await t.test("rejects fully inset errors and flags other clipping for visual review", async (t) => {
    const { checks } = await runExample(t, `${origin}/clipped-errors`, 1, timing);
    assert.equal(checks.find(({ check }) => check === "empty-submit")?.passed, false);
    const [inset, circle] = checks.filter(({ check }) => check === "field-message");
    assert.equal(inset?.passed, false);
    assert.equal(circle?.passed, false);
    assert.partialDeepStrictEqual(inset.evidence.feedback, { visible: false });
    assert.partialDeepStrictEqual(circle.evidence.feedback, { visibility: "manual-review" });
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

  // Each runner has a 30-second process limit, so a hang fails these tests instead of stalling the suite.
  const bounded = { timeout: 60_000 };

  await t.test("reports a native form submission as unsupported instead of holding the navigation", bounded, async (t) => {
    const { checks } = await runExample(t, `${origin}/native-submit`, 1, timing);
    assert.deepEqual(checks.filter(({ passed }) => passed).map(({ check }) => check),
      ["empty-submit", "field-message", "field-message"]);
    for (const { status, evidence } of checks.filter(({ passed }) => !passed)) {
      assert.equal(status, "unmeasured");
      assert.equal(evidence.reason, "native-submission-unsupported");
    }
  });

  await t.test("does not treat a post in a widget frame as a native submission of the form", bounded, async (t) => {
    const { checks } = await runExample(t, `${origin}/frame-post`, 0, { ...timing, ignoreWrites: ["/widget"] });
    assert.deepEqual(checks.filter(({ status }) => status !== "passed").map(({ check, evidence }) => [check, evidence.reason]), []);
  });

  await t.test("ignores writes blocked before activation and configured analytics writes", bounded, async (t) => {
    const pageLoad = await runExample(t, `${origin}/page-load-beacon`, 0, timing);
    const empty = pageLoad.checks.find(({ check }) => check === "empty-submit");
    assert.equal(empty?.evidence.blockedWritesBeforeActivation, 1);
    assert.partialDeepStrictEqual(pageLoad.checks.find(({ check }) => check === "preserve-on-error")?.evidence.network,
      { beforeActivation: { blockedWrites: 1 }, afterActivation: { blockedWrites: 0 } });

    const unlisted = await runExample(t, `${origin}/click-analytics`, 1, timing);
    assert.equal(unlisted.checks.find(({ check }) => check === "preserve-on-error")?.status, "failed");
    const listed = await runExample(t, `${origin}/click-analytics`, 0, { ...timing, ignoreWrites: ["/analytics"] });
    const recovery = listed.checks.find(({ check }) => check === "preserve-on-error");
    assert.equal(recovery?.evidence.blockedWrites, 0);
    assert.ok(Number(recovery.evidence.ignoredWrites) >= 1);
  });

  await t.test("treats a disabled Enter target during submission as a blocked duplicate", bounded, async (t) => {
    const { checks } = await runExample(t, `${origin}/disabled-fieldset`, 0, timing);
    const enter = checks.find(({ check }) => check === "duplicate-submit-enter");
    assert.equal(enter?.evidence.secondAttempt, "disabled");
    assert.equal(enter.evidence.enterTarget, "#email");
    assert.equal(enter.evidence.pendingPosts, 1);
  });

  await t.test("reports unsupported controls without running the scenarios", bounded, async (t) => {
    const report = await runExample(t, `${origin}/unsupported-controls`, 1, {
      ...timing,
      fields: [...planFields, { selector: "#terms", value: "on", error: { selector: "#terms-error" } },
        { selector: "#plan", value: "pro", error: { selector: "#plan-error" } },
        { selector: "#birth", value: "2000-01-01", error: { selector: "#birth-error" } }],
    });
    assert.equal(report.coverage.unmeasured, report.coverage.planned);
    for (const { evidence } of report.checks) {
      assert.equal(evidence.reason, "unsupported-control");
      assert.deepEqual(evidence.unsupported, [
        { selector: "#terms", control: "input[type=checkbox]" }, { selector: "#plan", control: "select" },
        { selector: "#birth", control: "input[type=date]" },
      ]);
    }
  });

  await t.test("reads contenteditable fields when checking preserved values", bounded, async (t) => {
    const { checks } = await runExample(t, `${origin}/contenteditable`, 1, {
      ...timing, fields: [...planFields, { selector: "#bio", value: "Synthetic bio", error: { selector: "#bio-error" } }],
    });
    const recovery = checks.find(({ check }) => check === "preserve-on-error");
    assert.equal(recovery?.passed, true);
    assert.deepEqual(recovery.evidence.fields, [
      { field: "#name", preserved: true }, { field: "#email", preserved: true }, { field: "#bio", preserved: true },
    ]);
  });

  // Generous timeouts keep these checks stable on a loaded machine. Each failure only waits for the limit.
  const robust = { timeoutMs: 2500, observationMs: 150 };

  await t.test("reads the invalid state from the accessibility tree", bounded, async (t) => {
    for (const variant of ["native-invalid-only", "aria-invalid-false"]) {
      const { checks } = await runExample(t, `${origin}/${variant}`, 1, robust);
      const validation = checks.filter(({ check }) => check === "empty-submit" || check === "field-message");
      assert.equal(validation.length, 3, variant);
      for (const { status, evidence } of validation) {
        assert.equal(status, "failed", variant);
        const feedback = [evidence.feedback].flat() as { visible: boolean; associated: boolean; invalid: boolean }[];
        assert.ok(feedback.every(({ visible, associated, invalid }) => visible && associated && !invalid), variant);
      }
    }
  });

  await t.test("reports a redirect after the response as a page navigation", bounded, async (t) => {
    const { checks } = await runExample(t, `${origin}/redirect-success`, 1, robust);
    assert.deepEqual(checks.filter(({ passed }) => passed).map(({ check }) => check),
      ["empty-submit", "field-message", "field-message"]);
    for (const { status, evidence } of checks.filter(({ passed }) => !passed)) {
      assert.equal(status, "unmeasured");
      assert.equal(evidence.reason, "page-navigated");
      assert.ok(Number(evidence.pageNavigations) >= 1);
    }
  });

  await t.test("blocks writes that only share the text of an ignored prefix", bounded, async (t) => {
    const report = await runExample(t, `${origin}/analytics-admin`, 1, { ...robust, ignoreWrites: ["/analytics"] });
    const recovery = report.checks.find(({ check }) => check === "preserve-on-error");
    assert.equal(recovery?.status, "failed");
    assert.equal(recovery.evidence.blockedWrites, 1);
    assert.equal(recovery.evidence.ignoredWrites, 0);
  });

  await t.test("skips the retry when retryAfterError is false", bounded, async (t) => {
    const report = await runExample(t, `${origin}/correct`, 0, { ...robust, retryAfterError: false });
    const recovery = report.checks.find(({ check }) => check === "preserve-on-error");
    assert.equal(recovery?.passed, true);
    assert.equal(recovery.evidence.posts, 1);
    assert.equal("retry" in recovery.evidence, false);
    assert.equal(report.coverage.retryAfterError, "not-planned");
  });

  await t.test("audits a submission sent with XMLHttpRequest", bounded, async (t) => {
    assert.match(variants.xhr, /XMLHttpRequest/);
    const correct = await runExample(t, `${origin}/xhr`, 0, robust);
    assert.equal(correct.coverage.retryAfterError, "passed");
    const broken = await runExample(t, `${origin}/xhr?variant=broken`, 1, robust);
    const failures = broken.checks.filter(({ passed }) => !passed);
    assert.deepEqual(failures.map(({ check }) => check), ["preserve-on-error", "duplicate-submit", "duplicate-submit-enter"]);
    assert.equal(failures[1]?.evidence.pendingPosts, 2);
  });

  await t.test("checks a number field with an explicit case error and reports a refused value", bounded, async (t) => {
    const report = await runExample(t, `${origin}/number-field`, 1, {
      ...robust,
      fields: [...planFields, {
        selector: "#age", value: "30", error: { selector: "#age-error", text: "Enter your age." },
        invalidCases: [
          { value: "200", error: { selector: "#age-error", text: "from 18 to 120" } },
          { value: "not-a-number" },
        ],
      }],
    });
    assert.deepEqual(report.checks.filter(({ status }) => status !== "passed")
      .map(({ check, field, invalidCase, status }) => [check, field, invalidCase, status]),
    [["field-message", "#age", 2, "unmeasured"]]);
    const range = report.checks.find(({ field, invalidCase }) => field === "#age" && invalidCase === 1);
    assert.partialDeepStrictEqual(range?.evidence.feedback, { message: "#age-error", textMatches: true, passed: true });
    const refused = report.checks.find(({ field, invalidCase }) => field === "#age" && invalidCase === 2);
    assert.equal(refused?.evidence.reason, "value-not-accepted");
    assert.equal(refused.evidence.selector, "#age");
    assert.deepEqual(report.checks.find(({ check }) => check === "preserve-on-error")?.evidence.fields, [
      { field: "#name", preserved: true }, { field: "#email", preserved: true }, { field: "#age", preserved: true },
    ]);
    assert.doesNotMatch(JSON.stringify(report), /not-a-number/);
  });

  await t.test("sends Enter to a configured textarea or button", bounded, async (t) => {
    const enter = ({ checks }: Audit) => checks.find(({ check }) => check === "duplicate-submit-enter");
    const textarea = enter(await runExample(t, `${origin}/notes-textarea?variant=broken`, 1,
      { ...robust, enterTarget: "#notes" }));
    assert.equal(textarea?.status, "passed");
    assert.partialDeepStrictEqual(textarea.evidence, { secondAttempt: "pressed", enterTarget: "#notes", pendingPosts: 1 });

    const button = enter(await runExample(t, `${origin}/correct?variant=broken`, 1, { ...robust, enterTarget: "#register" }));
    assert.equal(button?.status, "failed");
    assert.partialDeepStrictEqual(button.evidence, { secondAttempt: "pressed", enterTarget: "#register", pendingPosts: 2 });
    const disabled = enter(await runExample(t, `${origin}/correct`, 0, { ...robust, enterTarget: "#register" }));
    assert.equal(disabled?.status, "passed");
    assert.partialDeepStrictEqual(disabled.evidence, { secondAttempt: "disabled", enterTarget: "#register", pendingPosts: 1 });
  });

  await t.test("treats an error moved before the start of the page as hidden", bounded, async (t) => {
    const { checks } = await runExample(t, `${origin}/offscreen-error`, 1, robust);
    assert.equal(checks.find(({ check }) => check === "empty-submit")?.status, "failed");
    const name = checks.find(({ check, field, invalidCase }) => check === "field-message" && field === "#name" &&
      invalidCase === undefined);
    assert.partialDeepStrictEqual(name?.evidence.feedback, { visible: false, associated: true, passed: false });
  });

  await t.test("keeps a message visible when a clipping ancestor does not contain its box", bounded, async (t) => {
    const variants = ["dialog-in-clipped-card", "fixed-in-clipped-wrapper", "contents-wrapper", "scrolled-panel"];
    for (const variant of variants) {
      const report = await runExample(t, `${origin}/${variant}`, 0, robust);
      assert.equal(report.coverage.status, "measured", variant);
    }
  });

  await t.test("records the retry when its success redirects the page", bounded, async (t) => {
    const report = await runExample(t, `${origin}/redirect-success`, 1, robust);
    const recovery = report.checks.find(({ check }) => check === "preserve-on-error");
    assert.equal(recovery?.status, "unmeasured");
    assert.equal(recovery.evidence.reason, "page-navigated");
    assert.partialDeepStrictEqual(recovery.evidence.retry, {
      status: "unmeasured", evidence: { reason: "page-navigated", previousPosts: 1 },
    });
    assert.equal(report.coverage.retryAfterError, "unmeasured");
  });

  await t.test("matches plan text against the source text of a transformed message", bounded, async (t) => {
    const report = await runExample(t, `${origin}/uppercase-errors`, 0, robust);
    const fields = report.checks.filter(({ check }) => check === "field-message");
    assert.ok(fields.every(({ evidence }) => (evidence.feedback as { textMatches: boolean }).textMatches));
  });

  await t.test("counts a message reachable inside a scroll container as visible", bounded, async (t) => {
    for (const variant of ["below-fold", "app-shell"]) {
      const report = await runExample(t, `${origin}/${variant}`, 0, robust);
      assert.equal(report.coverage.status, "measured", variant);
    }
    const { checks } = await runExample(t, `${origin}/app-shell-offscreen-error`, 1, robust);
    const name = checks.find(({ check, field, invalidCase }) => check === "field-message" && field === "#name" &&
      invalidCase === undefined);
    assert.partialDeepStrictEqual(name?.evidence.feedback, { visible: false, associated: true, passed: false });
  });

  await t.test("does not match plan text that only a hidden part of the message contains", bounded, async (t) => {
    const { checks } = await runExample(t, `${origin}/hidden-span-error`, 1, robust);
    const name = checks.find(({ check, field, invalidCase }) => check === "field-message" && field === "#name" &&
      invalidCase === undefined);
    assert.partialDeepStrictEqual(name?.evidence.feedback, { visible: true, textMatches: false, passed: false });
  });

  await t.test("counts a message at the top of a column-reverse scroll container as visible", bounded, async (t) => {
    const report = await runExample(t, `${origin}/column-reverse-log`, 0, robust);
    assert.equal(report.coverage.status, "measured");
  });

  await t.test("treats a fixed toast above the viewport of a scrolled page as hidden", bounded, async (t) => {
    const { checks } = await runExample(t, `${origin}/fixed-toast-above-page`, 1, robust);
    const duplicate = checks.find(({ check }) => check === "duplicate-submit");
    assert.equal(duplicate?.status, "failed");
    assert.equal(duplicate.evidence.successShown, false);
  });

  await t.test("keeps the evidence measured before a redirect replaced the page", bounded, async (t) => {
    const report = await runExample(t, `${origin}/redirect-success`, 1, robust);
    const recovery = report.checks.find(({ check }) => check === "preserve-on-error");
    assert.equal(recovery?.status, "unmeasured");
    assert.equal(recovery.evidence.reason, "page-navigated");
    assert.partialDeepStrictEqual(recovery.evidence.beforeNavigation, {
      errorShown: true,
      fields: [{ field: "#name", preserved: true }, { field: "#email", preserved: true }],
      response: { delivered: true, shown: true },
    });
    assert.equal("retry" in recovery.evidence.beforeNavigation, false);
  });
});
