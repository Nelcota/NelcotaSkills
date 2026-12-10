import assert from "node:assert/strict";

type Order = { id: string };

type OrderReads = {
  authorize: (userId: string) => Promise<string>;
  loadPage: (scope: string) => Promise<Order[]>;
  count: (scope: string) => Promise<number>;
};

export async function getOrderSummary(reads: OrderReads, userId: string) {
  const scope = await reads.authorize(userId);

  const [orders, total] = await Promise.all([
    reads.loadPage(scope),
    reads.count(scope),
  ]);

  return { orders, total };
}

if (import.meta.main) {
  const authorization = Promise.withResolvers<string>();
  const page = Promise.withResolvers<Order[]>();
  const count = Promise.withResolvers<number>();
  const calls: string[] = [];

  const reads: OrderReads = {
    authorize(userId) {
      calls.push(`authorize ${userId}`);
      return authorization.promise;
    },
    loadPage(scope) {
      calls.push(`load page ${scope}`);
      return page.promise;
    },
    count(scope) {
      calls.push(`count ${scope}`);
      return count.promise;
    },
  };

  const summary = getOrderSummary(reads, "user-1");
  assert.deepEqual(calls, ["authorize user-1"]);

  authorization.resolve("shop-1");
  await Promise.resolve();
  assert.deepEqual(calls, ["authorize user-1", "load page shop-1", "count shop-1"]);

  count.resolve(42);
  page.resolve([{ id: "1025" }]);
  assert.deepEqual(await summary, { orders: [{ id: "1025" }], total: 42 });

  calls.length = 0;
  const denied = { ...reads, authorize: () => Promise.reject(new Error("Access denied")) };
  await assert.rejects(getOrderSummary(denied, "user-2"), /Access denied/);
  assert.deepEqual(calls, []);

  const pendingPage = Promise.withResolvers<Order[]>();
  let pageFinished = false;
  const failingCount = getOrderSummary({
    authorize: () => Promise.resolve("shop-1"),
    loadPage: () => pendingPage.promise.then((orders) => {
      pageFinished = true;
      return orders;
    }),
    count: () => Promise.reject(new Error("Count unavailable")),
  }, "user-1");

  await assert.rejects(failingCount, /Count unavailable/);
  assert.equal(pageFinished, false);
  pendingPage.resolve([{ id: "1025" }]);
  await pendingPage.promise;
  assert.equal(pageFinished, true);

  console.log("Verified authorization order, concurrent reads, and the effect of a failed count.");
}
