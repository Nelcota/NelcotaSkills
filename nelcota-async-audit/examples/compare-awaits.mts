import assert from "node:assert/strict";

type Reads = {
  page: () => Promise<string[]>;
  count: () => Promise<number>;
};

async function serial(reads: Reads) {
  const orders = await reads.page();
  const total = await reads.count();
  return { orders, total };
}

async function startThenAwait(reads: Reads) {
  const page = reads.page();
  const count = reads.count();

  // This comparison uses reads that fulfill. If count rejected while page is pending, the rejection
  // would have no handler: Node's default --unhandled-rejections=throw mode would end the process,
  // and a browser would fire unhandledrejection. The order summary example covers a joined rejection.
  const orders = await page;
  const total = await count;
  return { orders, total };
}

async function startAfterShortAwait(reads: Reads) {
  const page = reads.page();
  // Yield twice to let the queued page read start before submitting the count.
  await Promise.resolve();
  await Promise.resolve();
  const count = reads.count();
  const [orders, total] = await Promise.all([page, count]);
  return { orders, total };
}

async function join(reads: Reads) {
  const [orders, total] = await Promise.all([reads.page(), reads.count()]);
  return { orders, total };
}

const comparisons = [
  { label: "Serial calls", read: serial, submitted: ["page"], started: ["page"] },
  { label: "Early starts, separate awaits", read: startThenAwait, submitted: ["page", "count"], started: ["page", "count"] },
  { label: "Early starts, joined awaits", read: join, submitted: ["page", "count"], started: ["page", "count"] },
  { label: "Count starts after a short await", read: startAfterShortAwait, submitted: ["page", "count"], started: ["page", "count"] },
  { label: "Joined calls, one execution slot", read: join, submitted: ["page", "count"], started: ["page"], singleSlot: true },
];

for (const { label, read, singleSlot, submitted, started } of comparisons) {
  const page = Promise.withResolvers<string[]>();
  const count = Promise.withResolvers<number>();
  const pageStarted = Promise.withResolvers<void>();
  const countStarted = Promise.withResolvers<void>();
  const submissions: string[] = [];
  const starts: string[] = [];
  let slot = Promise.resolve();

  function submit<T>(name: string, work: () => Promise<T>) {
    submissions.push(name);

    function start() {
      starts.push(name);
      return work();
    }

    if (!singleSlot) return start();

    const result = slot.then(start);
    slot = result.then(() => {}, () => {});
    return result;
  }

  const summary = read({
    page: () => submit("page", () => {
      pageStarted.resolve();
      return page.promise;
    }),
    count: () => submit("count", () => {
      countStarted.resolve();
      return count.promise;
    }),
  });

  // A macrotask lets queued microtasks submit and start later work while the page stays pending.
  await pageStarted.promise;
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(submissions, submitted, label);
  assert.deepEqual(starts, started, label);
  console.log(`${label}: submitted ${submissions.join(", ")}, started ${starts.join(", ")}.`);

  page.resolve(["1025"]);
  await countStarted.promise;
  count.resolve(42);
  assert.deepEqual(await summary, { orders: ["1025"], total: 42 }, label);
}
