import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { auditModal } from "../nelcota-keyboard-audit/scripts/modal.mts";
import { parseModalPlan } from "../nelcota-keyboard-audit/scripts/plan.mts";
import type { ModalPlan } from "../nelcota-keyboard-audit/scripts/plan.mts";

const skill = new URL("../nelcota-keyboard-audit/", import.meta.url);

function runExample(
  t: TestContext,
  broken: boolean,
  captureFocus = false,
  customize?: (html: string) => string,
  overrides?: Partial<Omit<ModalPlan, "returnToOpener">>,
) {
  const output = mkdtempSync(join(tmpdir(), "nelcota-keyboard-test-"));
  t.after(() => rmSync(output, { recursive: true, force: true }));

  let page = new URL("examples/modal.html", skill);
  if (customize) {
    const html = customize(readFileSync(page, "utf8"));
    page = pathToFileURL(join(output, "custom.html"));
    writeFileSync(page, html);
  }
  if (broken) page.searchParams.set("variant", "broken");

  const script = fileURLToPath(new URL("scripts/audit.mts", skill));
  let plan = fileURLToPath(new URL("examples/modal.json", skill));
  if (overrides) {
    const sample = JSON.parse(readFileSync(plan, "utf8"));
    plan = join(output, "custom.json");
    writeFileSync(plan, JSON.stringify({ ...sample, ...overrides }));
  }
  const args = [script, page.href, plan, output, ...(captureFocus ? ["--capture-focus"] : [])];
  const result = spawnSync(process.execPath, args, { encoding: "utf8", timeout: 30_000 });

  assert.ifError(result.error);
  if (result.status !== 2) assert.equal(result.stderr, "");
  const report: Awaited<ReturnType<typeof auditModal>> & {
    focusVisibility: { status: string; passingStepCaptures: boolean; screenshots: string[] };
  } = JSON.parse(result.stdout);
  assert.deepEqual(JSON.parse(readFileSync(join(output, "keyboard-audit.json"), "utf8")), report);

  return { status: result.status, stderr: result.stderr, ...report };
}

test("reusing a page releases the navigation observer after success and failure", async (t) => {
  const outDir = mkdtempSync(join(tmpdir(), "nelcota-keyboard-reuse-"));
  t.after(() => rmSync(outDir, { recursive: true, force: true }));
  const executablePath = process.env.CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  t.after(() => browser.close());
  const page = await browser.newPage();
  const plan = parseModalPlan(JSON.parse(readFileSync(new URL("examples/modal.json", skill), "utf8")));
  const existing = () => {};
  page.on("request", existing);
  assert.ok("listenerCount" in page && typeof page.listenerCount === "function");
  const listeners = page.listenerCount("request");
  for (const broken of [false, true]) {
    await page.goto(new URL("examples/modal.html" + (broken ? "?variant=broken" : ""), skill).href);
    const report = await auditModal(page, plan, { outDir, captureFocus: false });
    assert.equal(report.passed, !broken);
    assert.equal(page.listenerCount("request"), listeners);
  }
});

test("audits a correct native modal in Chromium using only the keyboard", (t) => {
  const result = runExample(t, false, true);
  const { steps } = result;

  assert.equal(result.status, 0);
  assert.equal(result.passed, true);
  assert.equal(steps.find(({ phase, status }) => phase === "reach-opener" && status === "passed")?.key, "Tab");
  assert.equal(steps.find(({ phase }) => phase === "open-modal")?.key, "Enter");
  assert.equal(steps.find(({ phase }) => phase === "initial-focus")?.focused?.id, "display-name");

  for (const [phase, expected] of [
    ["tab-forward", ["cancel-settings", "done-settings", "display-name"]],
    ["tab-backward", ["done-settings", "cancel-settings", "display-name"]],
  ] as const) {
    const tabSteps = steps.filter((step) => step.phase === phase && step.status === "passed");
    assert.deepEqual(tabSteps.map(({ focused }) => focused?.id), expected);
    assert.ok(tabSteps.every(({ insideModal }) => insideModal));
    assert.ok(tabSteps.every(({ screenshot }) => screenshot && existsSync(screenshot)));
  }

  assert.equal(steps.find(({ phase }) => phase === "close-modal")?.key, "Escape");
  assert.equal(steps.at(-1)?.focused?.id, "open-settings");
  assert.equal(result.coverage.status, "measured");
  assert.deepEqual(result.coverage.dismissal, { plannedKeys: ["Escape"], attemptedKeys: ["Escape"] });
  // Chromium leaves a native modal for the browser UI once at its edge in each direction.
  const boundary = steps.filter(({ browserBoundary }) => browserBoundary);
  assert.equal(result.coverage.browserBoundaryObservations, 2);
  assert.deepEqual(boundary.map(({ phase, key, status, expected, insideModal, focused }) =>
    [phase, key, status, expected, insideModal, focused?.tag]), [
    ["tab-forward", "Tab", "observed", "#display-name", false, "body"],
    ["tab-backward", "Shift+Tab", "observed", "#done-settings", false, "body"],
  ]);
  for (const visit of boundary) {
    const next = steps[steps.indexOf(visit) + 1];
    assert.deepEqual([next?.phase, next?.status, next?.expected], [visit.phase, "passed", visit.expected]);
  }
  assert.deepEqual(steps.filter(({ phase }) => phase === "tab-forward").map(({ status }) => status),
    ["passed", "passed", "observed", "passed"]);
  assert.deepEqual(steps.filter(({ phase }) => phase === "tab-backward").map(({ status }) => status),
    ["observed", "passed", "passed", "passed"]);
});

test("fails a second visit to the browser UI in the same native dialog cycle", (t) => {
  // Moving focus to the first control before the default Shift+Tab action sends focus to the browser UI again.
  const result = runExample(t, false, false, (html) => html.replace("</script>", `
    document.querySelector('#settings-dialog').addEventListener('keydown', (event) => {
      if (event.key === 'Tab' && event.shiftKey && document.activeElement.id === 'done-settings') {
        document.querySelector('#display-name').focus();
      }
    });
    </script>`));

  assert.equal(result.status, 1);
  const backward = result.steps.filter(({ phase }) => phase === "tab-backward");
  assert.deepEqual(backward.map(({ status, browserBoundary }) => [status, browserBoundary ?? false]),
    [["observed", true], ["passed", false], ["failed", true]]);
  assert.equal(backward.at(-1)?.expected, "#cancel-settings");
  assert.match(backward.at(-1)?.detail ?? "", /Focus left the modal/);
  assert.equal(result.coverage.browserBoundaryObservations, 3);
});

test("fails a non-native modal whose focus reaches the browser UI", (t) => {
  const result = runExample(t, false, false, () => `<!doctype html>
    <button id="open-settings">Open</button>
    <div id="settings-dialog" role="dialog" aria-modal="true" hidden>
      <button id="cancel-settings">Cancel</button>
      <button id="done-settings">Done</button>
    </div>
    <script>
      const modal = document.querySelector('#settings-dialog');
      const opener = document.querySelector('#open-settings');
      opener.addEventListener('click', () => {
        modal.hidden = false;
        document.querySelector('#cancel-settings').focus();
      });
      modal.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') { modal.hidden = true; opener.focus(); }
      });
    </script>`, { initialFocus: "#cancel-settings", tabOrder: ["#cancel-settings", "#done-settings"] });

  assert.equal(result.status, 1);
  const last = result.steps.at(-1);
  assert.deepEqual([last?.phase, last?.status, last?.browserBoundary, last?.expected],
    ["tab-forward", "failed", true, "#cancel-settings"]);
  assert.equal(last?.detail, "Focus reached the browser UI from a modal whose surroundings are not inert.");
  assert.equal(result.steps.filter(({ phase, status }) => phase === "tab-forward" && status === "observed").length, 0);
});

function inertDialog(outsideInert: boolean) {
  return `<!doctype html>
    <main id="page"><button id="open-settings">Open</button></main>
    <aside id="aside"><button id="outside">Outside</button></aside>
    <div id="settings-dialog" role="dialog" aria-modal="true" hidden>
      <button id="cancel-settings">Cancel</button>
      <button id="done-settings">Done</button>
    </div>
    <script>
      const modal = document.querySelector('#settings-dialog');
      const opener = document.querySelector('#open-settings');
      const isolated = [document.querySelector('#page'), ...(${outsideInert} ? [document.querySelector('#aside')] : [])];
      opener.addEventListener('click', () => {
        modal.hidden = false;
        for (const element of isolated) element.inert = true;
        document.querySelector('#cancel-settings').focus();
      });
      modal.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape') return;
        modal.hidden = true;
        for (const element of isolated) element.inert = false;
        opener.focus();
      });
    </script>`;
}

test("accepts the browser UI visit of a custom modal that makes the rest of the page inert", (t) => {
  const overrides = { initialFocus: "#cancel-settings", tabOrder: ["#cancel-settings", "#done-settings"] };
  const result = runExample(t, false, false, () => inertDialog(true), overrides);

  assert.equal(result.status, 0);
  assert.equal(result.coverage.browserBoundaryObservations, 2);
  assert.deepEqual(result.steps.filter(({ phase }) => phase === "tab-forward").map(({ status }) => status),
    ["passed", "observed", "passed"]);

  // A control left outside the inert region can receive focus after the browser UI.
  const partial = runExample(t, false, false, () => inertDialog(false), overrides);
  assert.equal(partial.status, 1);
  const last = partial.steps.at(-1);
  assert.deepEqual([last?.phase, last?.status, last?.browserBoundary], ["tab-forward", "failed", true]);
  assert.equal(last?.detail, "Focus reached the browser UI from a modal whose surroundings are not inert.");
});

test("accepts the browser UI visit of an inert page beside a backdrop with nothing focusable", (t) => {
  const overrides = { initialFocus: "#cancel-settings", tabOrder: ["#cancel-settings", "#done-settings"] };
  const result = runExample(t, false, false, () => `<!doctype html>
    <main id="page"><button id="open-settings">Open</button></main>
    <div id="backdrop" hidden style="position: fixed; inset: 0; background: #0004"><span>Decoration</span></div>
    <div id="settings-dialog" role="dialog" aria-modal="true" hidden style="position: relative">
      <button id="cancel-settings">Cancel</button>
      <button id="done-settings">Done</button>
    </div>
    <script>
      const modal = document.querySelector('#settings-dialog');
      const opener = document.querySelector('#open-settings');
      const backdrop = document.querySelector('#backdrop');
      const page = document.querySelector('#page');
      opener.addEventListener('click', () => {
        modal.hidden = backdrop.hidden = false;
        page.inert = true;
        document.querySelector('#cancel-settings').focus();
      });
      modal.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape') return;
        modal.hidden = backdrop.hidden = true;
        page.inert = false;
        opener.focus();
      });
    </script>`, overrides);

  assert.equal(result.status, 0);
  assert.equal(result.coverage.browserBoundaryObservations, 2);

  // Chromium makes a scroll container beside the modal keyboard-focusable.
  const scroller = runExample(t, false, false, () => `<!doctype html>
    <main id="page"><button id="open-settings">Open</button></main>
    <div id="log" style="height: 40px; overflow: auto"><p style="height: 400px">Log</p></div>
    <div id="settings-dialog" role="dialog" aria-modal="true" hidden>
      <button id="cancel-settings">Cancel</button>
      <button id="done-settings">Done</button>
    </div>
    <script>
      document.querySelector('#open-settings').addEventListener('click', () => {
        document.querySelector('#settings-dialog').hidden = false;
        document.querySelector('#page').inert = true;
        document.querySelector('#cancel-settings').focus();
      });
    </script>`, overrides);
  assert.equal(scroller.status, 1);
  const leak = scroller.steps.at(-1);
  assert.deepEqual([leak?.phase, leak?.status, leak?.browserBoundary], ["tab-forward", "failed", true]);
  assert.equal(leak?.detail, "Focus reached the browser UI from a modal whose surroundings are not inert.");
});

test("fails initial focus that moves away after first landing on the expected element", (t) => {
  const result = runExample(t, false, false, (html) => html.replace("</script>", `
    document.querySelector('#settings-dialog').addEventListener('toggle', (event) => {
      if (event.newState === 'open') setTimeout(() => document.querySelector('#cancel-settings').focus(), 200);
    });
    </script>`), { initialFocusStableMs: 1000 });

  assert.equal(result.status, 1);
  const initial = result.steps.find(({ phase }) => phase === "initial-focus");
  assert.equal(initial?.status, "failed");
  assert.equal(initial?.focused?.id, "cancel-settings");
  assert.match(initial?.detail ?? "", /stabilization/);
  assert.equal(result.steps.filter(({ phase }) => phase === "tab-forward").length, 0);
});

test("reports initial focus blurred to the body during the stabilization window", (t) => {
  const result = runExample(t, false, false, (html) => html.replace("</script>", `
    document.querySelector('#settings-dialog').addEventListener('toggle', (event) => {
      if (event.newState === 'open') setTimeout(() => document.activeElement.blur(), 200);
    });
    </script>`), { initialFocusStableMs: 1000 });

  assert.equal(result.status, 1);
  const initial = result.steps.find(({ phase }) => phase === "initial-focus");
  assert.equal(initial?.status, "failed");
  assert.equal(initial?.focused?.tag, "body");
  assert.equal(initial?.detail, "Focus left the initial target during the stabilization window.");
});

function guardedDialog(mode: "sync" | "async" | "none" | "first") {
  return `<!doctype html>
    <button id="open-settings">Open</button>
    <button id="outside">Outside</button>
    <div id="trap" hidden>
      <div id="sentinel-start" tabindex="0"></div>
      <div id="settings-dialog" role="dialog" aria-modal="true">
        <button id="cancel-settings">Cancel</button>
        <button id="done-settings">Done</button>
      </div>
      <div id="sentinel-end" tabindex="0"></div>
    </div>
    <script>
      const trap = document.querySelector('#trap');
      const modal = document.querySelector('#settings-dialog');
      const opener = document.querySelector('#open-settings');
      const cancel = document.querySelector('#cancel-settings');
      const done = document.querySelector('#done-settings');
      let backward = false;
      opener.addEventListener('click', () => { trap.hidden = false; cancel.focus(); });
      document.addEventListener('keydown', (event) => {
        if (event.key === 'Tab') backward = event.shiftKey;
        if (event.key === 'Escape' && !trap.hidden) { trap.hidden = true; opener.focus(); }
      }, true);
      // Like MUI FocusTrap or react-focus-lock, send focus that leaves the dialog back inside.
      document.addEventListener('focusin', (event) => {
        if (trap.hidden || modal.contains(event.target) || '${mode}' === 'none') return;
        const next = '${mode}' === 'first' ? cancel : backward ? done : cancel;
        if ('${mode}' === 'async') setTimeout(() => next.focus(), 1); else next.focus();
      });
    </script>`;
}

test("records a focus guard next to the dialog that returns focus to the expected stop", (t) => {
  const overrides = { initialFocus: "#cancel-settings", tabOrder: ["#cancel-settings", "#done-settings"] };
  for (const mode of ["sync", "async"] as const) {
    const result = runExample(t, false, false, () => guardedDialog(mode), overrides);
    assert.equal(result.status, 0, mode);
    const guards = result.steps.filter(({ focusGuard }) => focusGuard);
    assert.deepEqual(guards.map(({ phase, status, focused, insideModal }) =>
      [phase, status, focused?.id, insideModal]), [
      ["tab-forward", "observed", "sentinel-end", false],
      ["tab-backward", "observed", "sentinel-start", false],
    ], mode);
    for (const visit of guards) {
      const next = result.steps[result.steps.indexOf(visit) + 1];
      assert.deepEqual([next?.status, next?.expected, next?.insideModal], ["passed", visit.expected, true]);
    }
    assert.equal(result.coverage.focusGuardObservations, 2);
  }

  // A focusable element outside the dialog that keeps focus is a leak.
  const kept = runExample(t, false, false, () => guardedDialog("none"), overrides);
  assert.equal(kept.status, 1);
  const last = kept.steps.at(-1);
  assert.deepEqual([last?.phase, last?.status, last?.focused?.id, last?.focusGuard],
    ["tab-forward", "failed", "sentinel-end", undefined]);

  // A guard that returns focus to a different stop is not accepted.
  const wrong = runExample(t, false, false, () => guardedDialog("first"), overrides);
  assert.equal(wrong.status, 1);
  assert.deepEqual([wrong.steps.at(-1)?.phase, wrong.steps.at(-1)?.status], ["tab-backward", "failed"]);
  assert.equal(wrong.coverage.focusGuardObservations, 1);
});

test("records a focus guard whose trap redirects before the probe sees the guard", (t) => {
  const overrides = { initialFocus: "#cancel-settings", tabOrder: ["#cancel-settings", "#done-settings"] };
  const result = runExample(t, false, false, () => `<!doctype html>
    <button id="open-settings">Open</button>
    <div id="trap" hidden>
      <div id="sentinel-start" tabindex="0"></div>
      <div id="settings-dialog" role="dialog" aria-modal="true">
        <button id="cancel-settings">Cancel</button>
        <button id="done-settings">Done</button>
      </div>
      <div id="sentinel-end" tabindex="0"></div>
    </div>
    <script>
      const trap = document.querySelector('#trap');
      const modal = document.querySelector('#settings-dialog');
      const opener = document.querySelector('#open-settings');
      const cancel = document.querySelector('#cancel-settings');
      const done = document.querySelector('#done-settings');
      opener.addEventListener('click', () => { trap.hidden = false; cancel.focus(); });
      document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && !trap.hidden) { trap.hidden = true; opener.focus(); }
      }, true);
      // Registered before the probe, so the focus it moves is reported before the guard's own event.
      window.addEventListener('focusin', (event) => {
        if (trap.hidden || modal.contains(event.target)) return;
        (event.target.id === 'sentinel-start' ? done : cancel).focus();
      }, true);
    </script>`, overrides);

  assert.equal(result.status, 0);
  assert.deepEqual(result.steps.filter(({ focusGuard }) => focusGuard).map(({ phase, focused }) =>
    [phase, focused?.id]), [["tab-forward", "sentinel-end"], ["tab-backward", "sentinel-start"]]);
  assert.equal(result.coverage.focusGuardObservations, 2);
});

test("passing focus order leaves visual focus pending when the indicator is hidden", (t) => {
  const result = runExample(t, false, true, (html) => html.replace("</style>",
    "*:focus, *:focus-visible { outline: none !important; box-shadow: none !important; }</style>"));
  assert.equal(result.passed, true);
  assert.equal(result.focusVisibility.status, "manual-review-required");
  assert.equal(result.focusVisibility.passingStepCaptures, true);
  const initial = result.steps.find(({ phase }) => phase === "initial-focus");
  assert.match(initial?.focused?.outline ?? "", /none/);
  assert.ok(initial?.screenshot && existsSync(initial.screenshot));
  assert.deepEqual(result.focusVisibility.screenshots, result.steps.flatMap(({ screenshot }) => screenshot ?? []));
});

test("keeps focus inside the modal across a nested open shadow tree", (t) => {
  const result = runExample(t, false, false, (html) => html.replace(
    /<input id="display-name"[^>]*>/,
    '<div><template shadowrootmode="open"><span><template shadowrootmode="open">' +
    '<input id="display-name" autofocus aria-label="Display name"></template></span></template></div>',
  ));
  assert.equal(result.status, 0);
  const initial = result.steps.find(({ phase }) => phase === "initial-focus");
  assert.equal(initial?.focused?.id, "display-name");
  assert.equal(initial.insideModal, true);
  assert.ok(result.steps.some(({ phase, focused, status }) =>
    phase === "tab-backward" && focused?.id === "display-name" && status === "passed"));
});

test("reports a modal that closes but sends focus to the wrong control", (t) => {
  const result = runExample(t, true);
  const failed = result.steps.filter(({ status }) => status === "failed");

  assert.equal(result.status, 1);
  assert.equal(result.passed, false);
  assert.equal(result.steps.find(({ phase }) => phase === "close-modal")?.status, "passed");
  assert.equal(failed.length, 1);
  const [failure] = failed;

  assert.equal(failure?.phase, "return-focus");
  assert.equal(failure.expected, "#open-settings");
  assert.equal(failure.focused?.id, "unrelated-action");
  assert.ok(failure.screenshot && existsSync(failure.screenshot));
  assert.equal(result.focusVisibility.passingStepCaptures, false);
  assert.deepEqual(result.focusVisibility.screenshots, [failure.screenshot]);
});

test("inventories slotted controls and distinguishes programmatic, disabled and inert candidates", (t) => {
  const result = runExample(t, false, false, (html) => html.replace(
    /<input id="display-name"[^>]*>/,
    `<div><template shadowrootmode="open"><slot></slot></template>
      <input id="display-name" autofocus aria-label="Display name">
      <span id="programmatic" tabindex="-1">Heading</span>
      <button id="disabled" disabled>Disabled</button>
      <span inert><button id="inert">Inert</button></span>
      <button id="hidden" hidden>Hidden</button>
    </div>`,
  ));

  assert.equal(result.status, 0);
  const candidates = result.coverage.inventories[0]?.candidates;
  assert.ok(candidates?.some(({ id, observed }) => id === "display-name" && observed));
  assert.ok(candidates?.some(({ id, kind, observed }) =>
    id === "programmatic" && kind === "programmatic-candidate" && !observed));
  assert.ok(candidates?.every(({ id }) => !["disabled", "inert", "hidden"].includes(id ?? "")));
});

test("reports frame focus as unmeasured and leaves later phases pending", (t) => {
  const result = runExample(t, false, false, (html) => html.replace(
    /<input id="display-name"[^>]*>/,
    '<iframe id="frame" title="Embedded controls" srcdoc="<button>One</button><button>Two</button>"></iframe>',
  ).replace('<dialog id="settings-dialog"', `<dialog id="settings-dialog" ontoggle="
    if(this.open) this.querySelector('iframe').contentDocument.querySelector('button').focus()
  "`), { initialFocus: "#frame", tabOrder: ["#frame"], timeoutMs: 1000 });

  assert.equal(result.status, 1);
  assert.equal(result.coverage.status, "partial");
  assert.deepEqual(result.coverage.uninspectedFrames.map(({ id }) => id), ["frame"]);
  assert.equal(result.steps.find(({ phase }) => phase === "initial-focus")?.status, "unmeasured");
  assert.equal(result.coverage.phases.find(({ phase }) => phase === "tab-forward")?.unexecuted, 1);
  assert.equal(result.coverage.phases.find(({ phase }) => phase === "return-focus")?.unexecuted, 1);
  assert.deepEqual(result.coverage.dismissal.attemptedKeys, []);
});

test("reports two CSS selectors for the same tab stop before verifying Tab", (t) => {
  const result = runExample(t, false, false, undefined, { tabOrder: ["#display-name", "input[autofocus]"] });

  assert.equal(result.status, 1);
  const last = result.steps.at(-1);
  assert.equal(last?.phase, "tab-targets");
  assert.match(last?.detail ?? "", /same element/);
  assert.equal(result.coverage.phases.find(({ phase }) => phase === "tab-forward")?.unexecuted, 2);
});

function staticHeadingDialog(escapeOnInitialReverse: boolean) {
  return `<!doctype html>
    <button id="open-settings">Open</button>
    <button id="outside">Outside</button>

    <div id="settings-dialog" role="dialog" aria-modal="true" hidden>
      <h2 id="heading" tabindex="-1">Settings</h2>
      <button id="cancel-settings">Cancel</button>
      <button id="done-settings">Done</button>
    </div>

    <script>
      const modal = document.querySelector('#settings-dialog');
      const opener = document.querySelector('#open-settings');
      const heading = document.querySelector('#heading');
      const cancel = document.querySelector('#cancel-settings');
      const done = document.querySelector('#done-settings');

      opener.addEventListener('click', () => {
        modal.hidden = false;
        heading.focus();
      });

      modal.onkeydown = (event) => {
        if (event.key === 'Escape') { modal.hidden = true; opener.focus(); }
        if (event.key !== 'Tab') return;
        event.preventDefault();
        if (document.activeElement === heading) {
          if (event.shiftKey && ${escapeOnInitialReverse}) document.querySelector('#outside').focus();
          (event.shiftKey ? done : cancel).focus();
        } else {
          (document.activeElement === cancel ? done : cancel).focus();
        }
      };
    </script>`;
}

test("starts Shift+Tab from a freshly opened modal and detects a transient focus escape", (t) => {
  const overrides = { initialFocus: "#heading", tabOrder: ["#cancel-settings", "#done-settings"] };
  const result = runExample(t, false, false, () => staticHeadingDialog(true), overrides);

  assert.equal(result.status, 1);
  assert.deepEqual(result.steps.filter(({ phase }) => phase === "initial-focus").map(({ run }) => run), [1, 2]);
  const failing = result.steps.at(-1);
  assert.equal(failing?.phase, "tab-backward");
  assert.equal(failing?.run, 2);
  assert.equal(failing?.focused?.id, "outside");
  assert.equal(result.coverage.phases.find(({ phase }) => phase === "tab-forward")?.passed, 3);
  assert.equal(result.coverage.phases.find(({ phase }) => phase === "tab-backward")?.unexecuted, 2);
  assert.equal(result.coverage.phases.find(({ phase }) => phase === "close-modal")?.unexecuted, 1);

  const correct = runExample(t, false, false, () => staticHeadingDialog(false), overrides);
  assert.equal(correct.status, 0);
  assert.equal(correct.coverage.phases.find(({ phase }) => phase === "tab-backward")?.passed, 3);
});

function headingNativeDialog(html: string) {
  return html.replace('<h1 id="dialog-title">', '<h1 id="dialog-title" tabindex="-1" autofocus>')
    .replace(/(<input id="display-name"[^>]*) autofocus>/, "$1>");
}

test("accepts both browser UI visits of a native dialog whose initial focus is outside the sequence", (t) => {
  const overrides = { initialFocus: "#dialog-title" };
  const result = runExample(t, false, false, headingNativeDialog, overrides);

  assert.equal(result.status, 0);
  const backward = result.steps.filter(({ phase }) => phase === "tab-backward");
  assert.deepEqual(backward.map(({ status, expected }) => [status, expected]), [
    ["observed", "#done-settings"], ["passed", "#done-settings"], ["passed", "#cancel-settings"],
    ["passed", "#display-name"], ["observed", "#done-settings"], ["passed", "#done-settings"],
  ]);
  assert.equal(result.coverage.phases.find(({ phase }) => phase === "tab-backward")?.passed, 4);

  // Moving focus to the first control before the default Shift+Tab action adds a visit inside the cycle.
  const leaking = runExample(t, false, false, (html) => headingNativeDialog(html).replace("</script>", `
    document.querySelector('#settings-dialog').addEventListener('keydown', (event) => {
      if (event.key === 'Tab' && event.shiftKey && document.activeElement.id === 'done-settings') {
        document.querySelector('#display-name').focus();
      }
    });
    </script>`), overrides);

  assert.equal(leaking.status, 1);
  const failing = leaking.steps.at(-1);
  assert.deepEqual([failing?.phase, failing?.run, failing?.status, failing?.expected],
    ["tab-backward", 2, "failed", "#cancel-settings"]);
});

test("waits for an opener that the application renders after the load event", (t) => {
  const result = runExample(t, false, false, (html) => html.replace("</script>", `
    const opener = document.querySelector('#open-settings');
    const [parent, next] = [opener.parentNode, opener.nextSibling];
    opener.remove();
    addEventListener('load', () => setTimeout(() => parent.insertBefore(opener, next), 300));
    </script>`));

  assert.equal(result.status, 0);
  assert.equal(result.steps.find(({ phase, status }) => phase === "reach-opener" && status === "passed")?.focused?.id,
    "open-settings");
});

test("accepts the browser UI boundary of a native modal dialog around the audited element", (t) => {
  const result = runExample(t, false, false, (html) => html
    .replace('<dialog id="settings-dialog" aria-labelledby="dialog-title">',
      '<dialog id="native"><div id="settings-dialog" role="dialog" aria-labelledby="dialog-title">')
    .replace("</dialog>", "</div></dialog>")
    .replace('commandfor="settings-dialog"', 'commandfor="native"'));

  assert.equal(result.status, 0);
  assert.equal(result.coverage.browserBoundaryObservations, 2);
});

test("audits a custom element host with display: contents around a native dialog", (t) => {
  const result = runExample(t, false, false, () => `<!doctype html>
    <button id="open-settings">Open</button>
    <x-dialog id="settings-dialog">
      <template shadowrootmode="open">
        <style>:host { display: contents; }</style>
        <dialog><slot></slot></dialog>
      </template>
      <input id="display-name" aria-label="Display name">
      <button id="cancel-settings">Cancel</button>
      <button id="done-settings">Done</button>
    </x-dialog>
    <script>
      const host = document.querySelector('#settings-dialog');
      document.querySelector('#open-settings').addEventListener('click', () => {
        host.shadowRoot.querySelector('dialog').showModal();
        document.querySelector('#display-name').focus();
      });
    </script>`);

  assert.equal(result.status, 0);
  assert.equal(result.coverage.browserBoundaryObservations, 2);
  assert.equal(result.steps.at(-1)?.focused?.id, "open-settings");
});

test("waits for an asynchronous Tab destination inside the same modal", (t) => {
  const result = runExample(t, false, false, (html) => html.replace("</script>", `
    document.querySelector('#settings-dialog').addEventListener('keydown', (event) => {
      if (event.key !== 'Tab' || event.shiftKey || document.activeElement.id !== 'display-name') return;
      event.preventDefault();
      setTimeout(() => document.querySelector('#cancel-settings').focus(), 60);
    });
    </script>`), { tabTimeoutMs: 400 });

  assert.equal(result.status, 0);
  assert.equal(result.steps.find(({ phase }) => phase === "tab-forward")?.focused?.id, "cancel-settings");
});

test("rejects a different control that inherits the default opener selector", (t) => {
  const result = runExample(t, false, false, (html) => html.replace("</script>", `
    document.querySelector('#settings-dialog').addEventListener('close', () => {
      const replacement = Object.assign(document.createElement('button'), {
        id:'open-settings', textContent:'Different action'
      });
      document.querySelector('#open-settings').replaceWith(replacement);
      replacement.focus();
    });
    </script>`));

  assert.equal(result.status, 1);
  assert.equal(result.steps.at(-1)?.focused?.label, "Different action");
  assert.match(result.steps.at(-1)?.detail ?? "", /replacement/);
});

test("detects focus leaving after a temporary return and supports an explicit alternate target", (t) => {
  const custom = (html: string) => html.replace("</script>", `
    document.querySelector('#settings-dialog').addEventListener('close', () => {
      setTimeout(() => document.querySelector('#unrelated-action').focus(), 150);
    });
    </script>`);
  const result = runExample(t, false, false, custom);
  assert.equal(result.status, 1);
  assert.equal(result.steps.at(-1)?.focused?.id, "unrelated-action");
  assert.match(result.steps.at(-1)?.detail ?? "", /stabilization/);

  const alternate = runExample(t, false, false, custom, { returnFocus: "#unrelated-action" });
  assert.equal(alternate.status, 0);
  assert.equal(alternate.steps.at(-1)?.focused?.id, "unrelated-action");
});

test("reports an already visible modal before pressing Enter", (t) => {
  const result = runExample(t, false, false, () => staticHeadingDialog(false).replace('aria-modal="true" hidden',
    'aria-modal="true"'), { initialFocus: "#heading" });

  assert.equal(result.status, 1);
  const last = result.steps.at(-1);
  assert.equal(last?.phase, "open-modal");
  assert.equal(last?.key, undefined);
  assert.match(last?.detail ?? "", /already open/);
  assert.equal(result.coverage.phases.find(({ phase }) => phase === "initial-focus")?.unexecuted, 1);
});

test("accepts a native dialog's browser boundary wherever the planned cycle starts, including positive tabindex", (t) => {
  const rotated = runExample(t, false, false, undefined,
    { tabOrder: ["#cancel-settings", "#done-settings", "#display-name"] });
  assert.equal(rotated.status, 0);

  const result = runExample(t, false, false,
    (html) => html.replace('id="cancel-settings"', 'id="cancel-settings" tabindex="1"'),
    { tabOrder: ["#display-name", "#done-settings", "#cancel-settings"] });
  assert.equal(result.status, 0);
  assert.deepEqual(result.steps.filter(({ phase, status }) => phase === "tab-forward" && status === "passed")
    .map(({ focused }) => focused?.id), ["done-settings", "cancel-settings", "display-name"]);
  assert.ok(result.coverage.inventories[0]?.candidates.some(({ id, tabIndex }) => id === "cancel-settings" && tabIndex === 1));
});

test("reports an ambiguous opener selector without pressing Tab", (t) => {
  const result = runExample(t, false, false, undefined, { opener: "button" });

  assert.equal(result.status, 1);
  assert.equal(result.steps.length, 1);
  assert.equal(result.steps[0]?.key, undefined);
  assert.match(result.steps[0]?.detail ?? "", /opener selector matched [2-9] elements/);
});

test("fails when the opener is not reached within maxOpenerTabs", (t) => {
  const result = runExample(t, false, false,
    (html) => html.replace('id="open-settings"', 'id="open-settings" tabindex="-1"'), { maxOpenerTabs: 3 });

  assert.equal(result.status, 1);
  assert.equal(result.steps.length, 3);
  assert.match(result.steps.at(-1)?.detail ?? "", /Tab limit/);
  assert.equal(result.coverage.phases.find(({ phase }) => phase === "open-modal")?.unexecuted, 1);
});

test("reports an Escape key that leaves the modal open", (t) => {
  const result = runExample(t, false, false, () => staticHeadingDialog(false)
    .replace("if (event.key === 'Escape') { modal.hidden = true; opener.focus(); }", ""),
  { initialFocus: "#heading", tabOrder: ["#cancel-settings", "#done-settings"] });

  assert.equal(result.status, 1);
  const last = result.steps.at(-1);
  assert.equal(last?.phase, "close-modal");
  assert.equal(last?.status, "failed");
  assert.match(last?.detail ?? "", /Escape did not close/);
  assert.equal(result.coverage.phases.find(({ phase }) => phase === "return-focus")?.unexecuted, 1);
});

test("fails when the opener is removed on close and focus falls to the body", (t) => {
  const result = runExample(t, false, false, (html) => html.replace("</script>", `
    document.querySelector('#settings-dialog').addEventListener('close', () => {
      document.querySelector('#open-settings').remove();
    });
    </script>`));

  assert.equal(result.status, 1);
  const last = result.steps.at(-1);
  assert.equal(last?.phase, "return-focus");
  assert.equal(last?.status, "failed");
  assert.equal(last?.focused?.tag, "body");
});

test("reports focus entering a frame during Tab as unmeasured", (t) => {
  const result = runExample(t, false, false, (html) => html.replace(/(<input id="display-name"[^>]*>)/,
    '$1<iframe id="frame" title="Embedded controls" srcdoc="<button>Inside</button>"></iframe>'));

  assert.equal(result.status, 1);
  const step = result.steps.find(({ phase }) => phase === "tab-forward");
  assert.equal(step?.status, "unmeasured");
  assert.match(step?.detail ?? "", /uninspected frame/);
  assert.equal(result.coverage.status, "partial");
  assert.deepEqual(result.coverage.uninspectedFrames.map(({ id }) => id), ["frame"]);
});

test("writes a partial report when Enter navigates to another document", (t) => {
  const result = runExample(t, false, false, () => `<!doctype html>
    <a id="open-settings" href="?open=1">Open settings</a>
    <dialog id="settings-dialog">
      <input id="display-name" autofocus>
      <button id="cancel-settings">Cancel</button>
      <button id="done-settings">Done</button>
    </dialog>
    <script>
      if (location.search.includes('open')) document.querySelector('#settings-dialog').showModal();
    </script>`);

  assert.equal(result.status, 2);
  assert.equal(result.passed, false);
  assert.match(result.error ?? "", /another document during the open-modal phase/);
  assert.match(result.stderr, /another document during the open-modal phase/);
  assert.equal(result.coverage.phases.find(({ phase }) => phase === "reach-opener")?.passed, 1);
  assert.equal(result.coverage.phases.find(({ phase }) => phase === "return-focus")?.unexecuted, 1);
});

function historyDialog(closeAction: string) {
  return `<!doctype html>
    <button id="open-settings">Open</button>
    <div id="settings-dialog" role="dialog" aria-modal="true" hidden>
      <button id="cancel-settings">Cancel</button>
      <button id="done-settings">Done</button>
    </div>
    <script>
      const modal = document.querySelector('#settings-dialog');
      const opener = document.querySelector('#open-settings');
      const cancel = document.querySelector('#cancel-settings');
      const done = document.querySelector('#done-settings');
      opener.addEventListener('click', () => {
        history.pushState({}, '', '#settings');
        modal.hidden = false;
        cancel.focus();
      });
      modal.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
          modal.hidden = true;
          opener.focus();
          ${closeAction}
        }
        if (event.key !== 'Tab') return;
        event.preventDefault();
        location.hash = document.activeElement === cancel ? 'done' : 'cancel';
        (document.activeElement === cancel ? done : cancel).focus();
      });
    </script>`;
}

test("ignores same-document history and hash changes", (t) => {
  const overrides = { initialFocus: "#cancel-settings", tabOrder: ["#cancel-settings", "#done-settings"] };
  const result = runExample(t, false, false, () => historyDialog("history.back();"), overrides);

  assert.equal(result.status, 0);
  assert.equal(result.error, null);
});

test("names the phase of a cross-document navigation after Escape", (t) => {
  const overrides = { initialFocus: "#cancel-settings", tabOrder: ["#cancel-settings", "#done-settings"] };
  const result = runExample(t, false, false, () => historyDialog("location.reload();"), overrides);

  assert.equal(result.status, 2);
  assert.match(result.error ?? "", /another document during the close-modal phase/);
  assert.doesNotMatch(result.error ?? "", /open-modal/);
  assert.equal(result.coverage.phases.find(({ phase }) => phase === "tab-backward")?.passed, 2);
  assert.equal(result.coverage.phases.find(({ phase }) => phase === "return-focus")?.unexecuted, 1);
});

function runInvalidPlan(t: TestContext, overrides: Record<string, unknown>) {
  const output = mkdtempSync(join(tmpdir(), "nelcota-keyboard-test-"));
  t.after(() => rmSync(output, { recursive: true, force: true }));
  const plan = join(output, "plan.json");
  const sample = JSON.parse(readFileSync(new URL("examples/modal.json", skill), "utf8"));
  writeFileSync(plan, JSON.stringify({ ...sample, ...overrides }));
  const page = new URL("examples/modal.html", skill).href;
  const script = fileURLToPath(new URL("scripts/audit.mts", skill));
  const result = spawnSync(process.execPath, [script, page, plan, output], { encoding: "utf8", timeout: 30_000 });

  assert.ifError(result.error);
  assert.equal(result.status, 2);
  assert.equal(result.stdout, "");
  assert.equal(existsSync(join(output, "keyboard-audit.json")), false);
  return result.stderr;
}

test("rejects an invalid plan with exit code 2", (t) => {
  assert.match(runInvalidPlan(t, { tabOrder: [] }), /tabOrder must contain/);
});

test("rejects an unknown plan key with exit code 2", (t) => {
  assert.equal(runInvalidPlan(t, { returnfocus: "#unrelated-action" }),
    'Unknown key "returnfocus" in the keyboard audit plan\n');
});

test("names the plan field of an invalid CSS selector before opening the page", (t) => {
  assert.equal(runInvalidPlan(t, { tabOrder: ["#display-name", "#cancel-settings", "##done"] }),
    'Invalid CSS selector in tabOrder[2]: "##done"\n');
});

test("reads a plan file that starts with a UTF-8 byte order mark", (t) => {
  const output = mkdtempSync(join(tmpdir(), "nelcota-keyboard-test-"));
  t.after(() => rmSync(output, { recursive: true, force: true }));
  const plan = join(output, "plan.json");
  writeFileSync(plan, `﻿${readFileSync(new URL("examples/modal.json", skill), "utf8")}`);
  const result = spawnSync(process.execPath, [fileURLToPath(new URL("scripts/audit.mts", skill)),
    new URL("examples/modal.html", skill).href, plan, join(output, "out")], { encoding: "utf8", timeout: 30_000 });

  assert.equal(result.stderr, "");
  assert.equal(result.status, 0);
});
