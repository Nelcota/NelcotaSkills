import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { z } from "zod";
import { compareBehavior, fallbackSamples } from "../nelcota-null-checks/examples/behavior-matrix.mts";
import { resolveRetryLimit } from "../nelcota-null-checks/examples/retry-limit.mts";

test("fallback matrix distinguishes absent inputs, signed zero, false, blank and NaN", () => {
  const rows = compareBehavior(fallbackSamples, v => v || 10, v => v ?? 10);
  assert.deepEqual(rows.filter(row => row.changed).map(row => row.after.value), [0, -0, false, "", NaN]);
  const equivalent = compareBehavior(fallbackSamples, v => v == null ? 10 : v, v => v ?? 10);
  assert.equal(equivalent.some(row => row.changed), false);
  const signed = compareBehavior([{ label: "zero", create: () => 0 }], n => n, n => -n);
  assert.equal(signed[0]?.changed, true);
});

test("matrix isolates writes, compares thrown values and makes property presence observable", () => {
  const samples = [{ label: "omitted", create: (): { retries?: number } => ({}) }];
  const writes = compareBehavior(samples, input => {
    input.retries = 0;
    return input;
  }, input => input);
  assert.deepEqual(writes[0]?.after.value, {});
  assert.equal(writes[0]?.changed, true);
  const reject = () => { throw new TypeError("invalid"); };
  assert.equal(compareBehavior(samples, reject, reject)[0]?.changed, false);
  assert.equal(compareBehavior(samples, reject, () => new TypeError("invalid"))[0]?.changed, true);
  const patch = { retries: undefined };
  assert.throws(() => resolveRetryLimit(3, patch), TypeError);
  assert.equal(resolveRetryLimit(3, JSON.parse(JSON.stringify(patch))), 3);
  assert.equal(resolveRetryLimit(3, JSON.parse('{"retries":null}')), null);
});

test("the Zod examples preserve omission, explicit undefined, null and false until a default runs", () => {
  const field = z.boolean();
  const inputs = [undefined, null, false, "false"];
  for (const [schema, expected] of [
    [field.optional(), [true, false, true, false]],
    [field.nullable(), [false, true, true, false]],
    [field.nullish(), [true, true, true, false]],
  ] as const) {
    assert.deepEqual(inputs.map(v => schema.safeParse(v).success), expected);
  }
  const patch = z.object({ enabled: field.nullish() });
  assert.deepEqual(patch.parse({}), {});
  assert.deepEqual(patch.parse({ enabled: undefined }), { enabled: undefined });
  const withDefault = z.object({ enabled: field.nullable().default(true) });
  assert.deepEqual(withDefault.parse({}), { enabled: true });
  assert.deepEqual(withDefault.parse({ enabled: null }), { enabled: null });
  assert.deepEqual(withDefault.parse({ enabled: false }), { enabled: false });
  assert.equal(z.coerce.boolean().parse("false"), true);
});

test("React renders a numeric zero child but preserves the visible branch for a positive count", () => {
  const samples = [0, 2].map(count => ({ label: String(count), create: () => count }));
  const badge = createElement("b", null, "New");
  const rows = compareBehavior(samples,
    count => renderToStaticMarkup(createElement("div", null, count && badge)),
    count => renderToStaticMarkup(createElement("div", null, count > 0 && badge)),
  );
  assert.equal(rows[0]?.before.value, "<div>0</div>");
  assert.equal(rows[0]?.after.value, "<div></div>");
  assert.equal(rows[1]?.changed, false);
  assert.equal(rows[1]?.after.value, "<div><b>New</b></div>");
});
