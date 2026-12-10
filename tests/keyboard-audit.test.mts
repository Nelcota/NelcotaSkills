import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { auditModal } from "../nelcota-keyboard-audit/scripts/modal.mts";

const skill = new URL("../nelcota-keyboard-audit/", import.meta.url);

function runExample(t: TestContext, broken: boolean, captureFocus = false, customize?: (html: string) => string) {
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
  const plan = fileURLToPath(new URL("examples/modal.json", skill));
  const args = [script, page.href, plan, output, ...(captureFocus ? ["--capture-focus"] : [])];
  const result = spawnSync(process.execPath, args, { encoding: "utf8", timeout: 30_000 });

  assert.ifError(result.error);
  assert.equal(result.stderr, "");
  const report: Awaited<ReturnType<typeof auditModal>> & {
    focusVisibility: { status: string; screenshotsEnabled: boolean };
  } = JSON.parse(result.stdout);
  assert.deepEqual(JSON.parse(readFileSync(join(output, "keyboard-audit.json"), "utf8")), report);

  return { status: result.status, ...report };
}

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
});

test("passing focus order leaves visual focus pending when the indicator is hidden", (t) => {
  const result = runExample(t, false, true, (html) => html.replace("</style>",
    "*:focus, *:focus-visible { outline: none !important; box-shadow: none !important; }</style>"));
  assert.equal(result.passed, true);
  assert.deepEqual(result.focusVisibility, { status: "manual-review-required", screenshotsEnabled: true });
  const initial = result.steps.find(({ phase }) => phase === "initial-focus");
  assert.match(initial?.focused?.outline ?? "", /none/);
  assert.ok(initial?.screenshot && existsSync(initial.screenshot));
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
});
