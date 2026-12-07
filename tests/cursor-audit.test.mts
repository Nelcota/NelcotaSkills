import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { renderControls } from "../nelcota-cursor-audit/examples/controls.mts";
import type { CursorPlan, PointResult } from "../nelcota-cursor-audit/scripts/audit.mts";

const skill = new URL("../nelcota-cursor-audit/", import.meta.url);
const script = fileURLToPath(new URL("scripts/audit.mts", skill));
const plan = new URL("examples/controls.json", skill);
const readPlan = (): CursorPlan => JSON.parse(readFileSync(plan, "utf8"));

function runAudit(t: TestContext, value: CursorPlan, ...options: string[]) {
  const folder = mkdtempSync(join(tmpdir(), "nelcota-cursor-test-"));
  const planFile = join(folder, "plan.json");
  const exampleFile = join(folder, "controls.html");
  writeFileSync(planFile, JSON.stringify(value));
  writeFileSync(exampleFile, renderControls());
  t.after(() => {
    unlinkSync(planFile);
    unlinkSync(exampleFile);
    rmdirSync(folder);
  });
  const example = pathToFileURL(exampleFile);
  const result = spawnSync(process.execPath, [script, example.href, planFile, ...options], {
    encoding: "utf8",
    timeout: 30_000,
  });
  assert.ifError(result.error);
  assert.equal(result.stderr, "");
  const { checks }: { checks: PointResult[] } = JSON.parse(result.stdout);
  return { code: result.status, checks };
}

test("measures the internal action, disabled button and handle without pressing or clicking", (t) => {
  const value = readPlan();
  value.checks.push({ selector: "#mouse-events", expect: "default" });
  const { code, checks } = runAudit(t, value);
  assert.equal(code, 0);
  assert.deepEqual(checks.map(({ hover }) => hover?.cursor), ["auto", "pointer", "not-allowed", "grab", "default"]);
  assert.equal(checks[1]?.hover?.target?.id, "details-label");
  assert.equal(checks[2]?.hover?.disabled, "native");
  assert.equal(checks[3]?.drag?.status, "skipped");
});

test("with explicit permission, measures the handle during and after dragging", (t) => {
  const { code, checks } = runAudit(t, readPlan(), "--allow-drag");
  assert.equal(code, 0);
  const handle = checks.find(({ selector }) => selector === "#handle");
  assert.ok(handle?.hover && handle.drag?.status === "measured");
  const { hover, drag } = handle;
  assert.deepEqual([hover.cursor, drag.during.cursor, drag.after.cursor], ["grab", "grabbing", "grab"]);
  assert.equal(drag.during.target?.id, "handle");
  assert.equal(drag.during.point.x - hover.point.x, 80);
});

test("reports a mismatch while still recording the remaining points", (t) => {
  const value = readPlan();
  const [title, action] = value.checks;
  assert.ok(title && action);
  title.expect = "pointer";
  delete action.expect;
  const { code, checks } = runAudit(t, value);
  assert.equal(code, 1);
  assert.equal(checks[0]?.hover?.status, "mismatch");
  assert.equal(checks[1]?.hover?.status, "observed");
  assert.equal(checks[3]?.hover?.status, "match");
});
