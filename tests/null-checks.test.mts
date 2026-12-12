import assert from "node:assert/strict";
import { test } from "node:test";
import { parseQuantityUpdate } from "../nelcota-null-checks/examples/quantity-update.mts";
import { resolveRetryLimit } from "../nelcota-null-checks/examples/retry-limit.mts";

test("distinguishes omitted, cleared and zero retry limits", () => {
  assert.equal(resolveRetryLimit(3, {}), 3);
  assert.equal(resolveRetryLimit(3, Object.create({ retries: 0 })), 3);
  assert.equal(resolveRetryLimit(3, { retries: null }), null);
  assert.equal(resolveRetryLimit(3, { retries: 0 }), 0);
  assert.equal(resolveRetryLimit(null, { retries: 1 }), 1);
});

test("rejects explicit undefined and invalid retry counts before applying defaults", () => {
  for (const retries of [undefined, false, "", "0", NaN, Infinity, -Infinity, 0.5, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => resolveRetryLimit(3, { retries }), TypeError, String(retries));
  }

  assert.throws(() => resolveRetryLimit(3, { retries: -1 }), RangeError);
  assert.equal(resolveRetryLimit(3, { retries: Number.MAX_SAFE_INTEGER }), Number.MAX_SAFE_INTEGER);
});

test("accepts the exact upper bound and rejects decimals above it before rounding", () => {
  for (const text of ["100", " 100 ", "+0100.000", "99.999999999999999"]) {
    assert.deepEqual(parseQuantityUpdate(text), { kind: "set", quantity: 100 }, text);
  }

  for (const text of ["100.01", "100.000000000000001", "+0100.000000000000001", "101"]) {
    assert.deepEqual(parseQuantityUpdate(text), { kind: "invalid", reason: "range" }, text);
  }
});

test("preserves the quantity update outcomes for missing values, invalid text and lower bounds", () => {
  assert.deepEqual(parseQuantityUpdate(undefined), { kind: "unchanged" });
  assert.deepEqual(parseQuantityUpdate(null), { kind: "clear" });

  for (const [inputs, reason] of [
    [[0, false, NaN, Infinity], "type"],
    [["", " "], "blank"],
    [["12abc", "Infinity", "NaN", "1e2"], "format"],
    [["-0.01", "0", "-0.0", "0.000", "+000", "-" + "9".repeat(400), "1000", "0001000", "9".repeat(400)], "range"],
    [["0." + "0".repeat(323) + "1", "+0." + "0".repeat(400) + "5"], "precision"],
  ] as const) {
    for (const input of inputs) {
      assert.deepEqual(parseQuantityUpdate(input), { kind: "invalid", reason }, String(input));
    }
  }

  for (const text of ["0.01", "99.99", "0." + "0".repeat(300) + "1", "000099"]) {
    assert.deepEqual(parseQuantityUpdate(text), { kind: "set", quantity: Number(text) }, text);
  }
});
