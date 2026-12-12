import assert from "node:assert/strict";

// Each Map write models an atomic commit. A restart retains only the committed data.
type Order = { totalCents: number; receiptPending: boolean };
type Store = Map<string, Order>;

function accept(orders: Store, orderId: string, totalCents: number) {
  const existing = orders.get(orderId);
  if (existing) {
    if (existing.totalCents !== totalCents) throw new Error("Conflicting order");
    return orderId;
  }
  orders.set(orderId, { totalCents, receiptPending: true });
  return orderId;
}

async function processPending(
  orders: Store,
  issueReceipt: (id: string, cents: number) => Promise<void>,
) {
  // One pass over independent jobs. Surface failures without blocking later orders.
  const failures: Error[] = [];
  for (const [id, order] of orders) {
    if (!order.receiptPending) continue;
    try {
      await issueReceipt(id, order.totalCents);
      orders.set(id, { ...order, receiptPending: false });
    } catch (cause) {
      failures.push(new Error(`Receipt pending for ${id}`, { cause }));
    }
  }
  if (failures.length) throw new AggregateError(failures, "Receipt delivery failed");
}

// The destination accepts one receipt per order, even when an acknowledgement is lost.
const receipts: { id: string; cents: number }[] = [];
const attempts: string[] = [];
const lostReply = new Error("Connection lost after issuing receipt");
async function issueReceipt(id: string, cents: number) {
  attempts.push(id);
  if (receipts.some((receipt) => receipt.id === id)) return;
  receipts.push({ id, cents });
  if (attempts.length === 1) throw lostReply;
}

// A crash between saving the order and scheduling the receipt leaves nothing to resume.
const splitWrite: Store = new Map([["1024", { totalCents: 500, receiptPending: false }]]);
await processPending(structuredClone(splitWrite), issueReceipt);
assert.deepEqual(attempts, []);

const orders: Store = new Map();
accept(orders, "1025", 700);
const recovered = structuredClone(orders); // Response lost after commit.
assert.deepEqual(recovered.get("1025"), { totalCents: 700, receiptPending: true });
assert.equal(accept(recovered, "1025", 700), "1025");
assert.throws(() => accept(recovered, "1025", 800), /Conflicting order/);
assert.equal(recovered.size, 1);

accept(recovered, "1026", 900);
await assert.rejects(processPending(recovered, issueReceipt), (error) => {
  assert.ok(error instanceof AggregateError);
  assert.equal(error.errors.length, 1);
  assert.match(error.errors[0].message, /1025/);
  assert.equal(error.errors[0].cause, lostReply);
  return true;
});
assert.equal(recovered.get("1025")?.receiptPending, true);
assert.equal(recovered.get("1026")?.receiptPending, false);
assert.deepEqual(attempts, ["1025", "1026"]);
const expected = [
  { id: "1025", cents: 700 },
  { id: "1026", cents: 900 },
];
assert.deepEqual(receipts, expected);

// Two workers pick up the same pending order before either records completion.
const restarted = structuredClone(recovered);
await Promise.all([
  processPending(restarted, issueReceipt),
  processPending(restarted, issueReceipt),
]);
assert.equal(restarted.get("1025")?.receiptPending, false);
accept(restarted, "1025", 700);
await processPending(restarted, issueReceipt);
assert.deepEqual(attempts, ["1025", "1026", "1025", "1025"]);
assert.deepEqual(receipts, expected);
console.log(
  "Verified recovery, independent orders and overlapping retries with one receipt per order.",
);
