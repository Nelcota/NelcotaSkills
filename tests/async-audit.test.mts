import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { promisify } from "node:util";

const run = promisify(execFile);
const examples = new URL("../nelcota-async-audit/examples/", import.meta.url);

async function runExample(name: string) {
  return run(process.execPath, [fileURLToPath(new URL(name, examples))], { timeout: 10_000 });
}

test("the order summary example verifies authorization order and failure handling", async () => {
  const { stdout } = await runExample("order-summary.mts");

  assert.match(stdout, /Verified authorization order, concurrent reads, and the effect of a failed count\./);
});

test("the await comparison reports submitted and started work for each case", async () => {
  const { stdout } = await runExample("compare-awaits.mts");

  assert.deepEqual(stdout.trim().split(/\r?\n/), [
    "Serial calls: submitted page, started page.",
    "Early starts, separate awaits: submitted page, count, started page, count.",
    "Early starts, joined awaits: submitted page, count, started page, count.",
    "Count starts after a short await: submitted page, count, started page, count.",
    "Joined calls, one execution slot: submitted page, count, started page.",
  ]);
});
