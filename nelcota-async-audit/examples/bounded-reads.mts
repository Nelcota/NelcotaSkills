import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Independent reads. Keep input order and drain active calls before reporting a failure.
export async function readBatch<T>(reads: readonly (() => Promise<T>)[], limit: number) {
  if (!Number.isSafeInteger(limit) || limit < 1) throw new RangeError("Invalid concurrency limit");

  const queue = reads.entries();
  const results: T[] = [];
  let failure: { reason: unknown } | undefined;

  async function worker() {
    while (!failure) {
      const next = queue.next();
      if (next.done) return;
      const [index, read] = next.value;
      try {
        results[index] = await read();
      } catch (reason) {
        failure ??= { reason };
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, reads.length) }, worker));
  if (failure) throw failure.reason;
  return results;
}

if (import.meta.main) {
  const first = Promise.withResolvers<string>();
  const second = Promise.withResolvers<string>();
  const starts: number[] = [];
  const batch = readBatch(
    [
      () => {
        starts.push(1);
        return first.promise;
      },
      () => {
        starts.push(2);
        return second.promise;
      },
      async () => {
        starts.push(3);
        return "third";
      },
    ],
    2,
  );
  assert.deepEqual(starts, [1, 2]);
  second.resolve("second");
  await setImmediate();
  assert.deepEqual(starts, [1, 2, 3]);
  first.resolve("first");
  assert.deepEqual(await batch, ["first", "second", "third"]);

  const active = Promise.withResolvers<string>();
  const failing = Promise.withResolvers<string>();
  let queuedStarted = false;
  let settled = false;
  const failedBatch = readBatch(
    [
      () => active.promise,
      () => failing.promise,
      async () => {
        queuedStarted = true;
        return "unexpected";
      },
    ],
    2,
  ).finally(() => {
    settled = true;
  });
  const rejected = assert.rejects(failedBatch, /Read failed/);
  failing.reject(new Error("Read failed"));
  await setImmediate();
  assert.equal(settled, false);
  active.resolve("done");
  await rejected;
  assert.equal(queuedStarted, false);
  console.log("Verified bounded starts, ordered results and draining after failure.");
}
