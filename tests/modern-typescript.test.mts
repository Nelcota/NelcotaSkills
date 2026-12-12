import assert from "node:assert/strict";
import { test } from "node:test";
import { handleOrder } from "../nelcota-modern-typescript/examples/order-request.mts";
import type { CreateOrder } from "../nelcota-modern-typescript/examples/order-request.mts";
import { assertNever, renderUser } from "../nelcota-modern-typescript/examples/remote-data.mts";
import type { RemoteData, User } from "../nelcota-modern-typescript/examples/remote-data.mts";
import { routes } from "../nelcota-modern-typescript/examples/routes.mts";
import type { Route, RouteName } from "../nelcota-modern-typescript/examples/routes.mts";

const request = (body: string) =>
  new Request("https://example.test/orders", { method: "POST", body });
const order = {
  customerId: "d84ddf57-0f9a-481b-a624-2ba5c6724aa7",
  items: [{ sku: "mug", qty: 2 }],
};

test("malformed JSON and invalid fields return distinct errors before any save", async () => {
  const unexpectedSave = async (): Promise<never> => assert.fail("saved invalid data");
  for (const body of ["{", ""]) {
    const response = await handleOrder(request(body), unexpectedSave);
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: "Malformed JSON" });
  }
  for (const invalid of [
    null, {}, { ...order, customerId: "invalid" }, { ...order, coupon: null },
    { ...order, items: [] },
    ...["", "  "].map(sku => ({ ...order, items: [{ sku, qty: 1 }] })),
    ...[0, -1, 1.5, "2", Number.MAX_SAFE_INTEGER + 1].map(qty =>
      ({ ...order, items: [{ sku: "mug", qty }] })),
  ]) {
    const response = await handleOrder(request(JSON.stringify(invalid)), unexpectedSave);
    assert.equal(response.status, 400);
    assert.ok(Object.hasOwn(await response.json(), "errors"));
  }
});

test("only parsed fields reach storage and only the public id leaves it", async () => {
  const saved: CreateOrder[] = [];
  const save = async (input: CreateOrder) => {
    saved.push(input);
    return { id: "order-1", internalNotes: "private" };
  };
  for (const valid of [order, { ...order, coupon: "" }]) {
    const body = { ...valid, price: 0, items: valid.items.map(item => ({ ...item, cost: 0 })) };
    const created = await handleOrder(request(JSON.stringify(body)), save);
    assert.equal(created.status, 201);
    assert.deepEqual(await created.json(), { id: "order-1" });
  }
  assert.deepEqual(saved, [order, { ...order, coupon: "" }]);
});

test("body read and persistence failures propagate even when they are SyntaxErrors", async () => {
  const failure = new SyntaxError("upstream failure");
  const init: RequestInit & { duplex: "half" } = {
    method: "POST",
    duplex: "half",
    body: new ReadableStream({ start(controller) { controller.error(failure); } }),
  };
  const broken = new Request("https://example.test/orders", init);
  await assert.rejects(handleOrder(broken, async () => assert.fail("unexpected save")), e => e === failure);
  await assert.rejects(handleOrder(request(JSON.stringify(order)), async () => { throw failure; }), e => e === failure);
});

test("the route and state examples preserve literal types and narrow each state", () => {
  const name: RouteName = "admin";
  const path: "/admin" = routes[name].path;
  assert.equal(path, "/admin");
  assert.equal(renderUser({ status: "idle" }), "—");
  assert.equal(renderUser({ status: "loading" }), "Loading…");
  assert.equal(renderUser({ status: "success", data: { name: "Alex" } }), "Alex");
  assert.equal(renderUser({ status: "error", error: new Error("Unavailable") }), "Unavailable");
});

test("the route and state examples reject invalid shapes and unhandled states at compile time", () => {
  // The root `tsc --noEmit` fails if any `@ts-expect-error` below stops matching an error.
  const mixed = { status: "success", data: { name: "Alex" }, error: new Error() } as const;
  const stale = { status: "loading", data: { name: "Alex" } } as const;
  // @ts-expect-error Stored values must satisfy exclusivity too.
  mixed satisfies RemoteData<User>;
  // @ts-expect-error Loading does not carry stale data in this model.
  stale satisfies RemoteData<User>;
  // @ts-expect-error exactOptionalPropertyTypes requires absence even for undefined.
  ({ status: "idle", error: undefined }) satisfies RemoteData<User>;
  // @ts-expect-error A success requires a payload.
  ({ status: "success" }) satisfies RemoteData<User>;
  // @ts-expect-error The registry retains its finite key set.
  "missing" satisfies RouteName;

  const invalid = {
    // @ts-expect-error `satisfies` rejects a path without the leading slash.
    home: { path: "home", auth: false },
  } as const satisfies Record<string, Route>;
  assert.equal(invalid.home.path, "home");

  type WithStale = RemoteData<User> | { status: "stale" };
  const render = (state: WithStale): string => {
    switch (state.status) {
      case "idle":
      case "loading":
        return state.status;
      case "success":
        return state.data.name;
      case "error":
        return state.error.message;
      default:
        // @ts-expect-error A new status reaches `assertNever` until the switch handles it.
        return assertNever(state);
    }
  };
  assert.throws(() => render({ status: "stale" }), /Unhandled case/);
});
