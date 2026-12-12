import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { promisify } from "node:util";
import { getOrderSummary } from "../nelcota-async-audit/examples/order-summary.mts";
import { readBatch } from "../nelcota-async-audit/examples/bounded-reads.mts";

const run = promisify(execFile);
const examples = new URL("../nelcota-async-audit/examples/", import.meta.url);

async function runExample(name: string) {
  return run(process.execPath, ["--unhandled-rejections=strict", fileURLToPath(new URL(name, examples))], { timeout: 10_000 });
}

test("the order summary example verifies authorization order and failure handling", async () => {
  const { stdout } = await runExample("order-summary.mts");

  assert.match(stdout, /Verified authorization order, concurrent reads, and the effect of a failed count\./);
});

test("a synchronous count error leaves a handler on the pending page read", async () => {
  const page = Promise.withResolvers<{ id: string }[]>();
  const started: string[] = [];
  const summary = getOrderSummary({
    authorize: async () => "shop-1",
    loadPage() {
      started.push("page");
      return page.promise;
    },
    count() {
      started.push("count");
      throw new Error("Count setup failed");
    },
  }, "user-1");

  await assert.rejects(summary, /Count setup failed/);
  assert.deepEqual(started, ["page", "count"]);
  // The test runner fails on an unhandled sibling rejection.
  page.reject(new Error("Page failed later"));
  await new Promise<void>((resolve) => setImmediate(resolve));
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

test("the bounded reads example checks overlap, ordering and draining on failure", async () => {
  await runExample("bounded-reads.mts");
});

test("bounded reads reject invalid limits and stop scheduling on setup failure", async () => {
  const calls: string[] = [];
  const read = async () => { calls.push("read"); return 1; };
  for (const limit of [0, -1, 1.5, Infinity]) {
    await assert.rejects(readBatch([read], limit), RangeError);
  }
  assert.deepEqual(await readBatch([], 2), []);
  await assert.rejects(readBatch([() => { throw new Error("Setup failed"); }, read], 2), /Setup failed/);
  assert.deepEqual(calls, []);
});

test("the handoff example checks recovery and duplicate delivery", async () => {
  await runExample("job-handoff.mts");
});

test("bounded reads retain the first failure when another in-flight read rejects later", async () => {
  const first = Promise.withResolvers<number>();
  const second = Promise.withResolvers<number>();
  const batch = readBatch([() => first.promise, () => second.promise], 2);
  const lost = new Error("First failure");
  const rejected = assert.rejects(batch, error => error === lost);
  second.reject(lost);
  await new Promise<void>(resolve => setImmediate(resolve));
  first.reject(new Error("Later failure"));
  await rejected;
});
