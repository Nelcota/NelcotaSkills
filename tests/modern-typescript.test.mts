import assert from "node:assert/strict";
import { test } from "node:test";
import { handleOrder } from "../nelcota-modern-typescript/examples/order-request.mts";
import type { CreateOrder } from "../nelcota-modern-typescript/examples/order-request.mts";
import { renderUser } from "../nelcota-modern-typescript/examples/remote-data.mts";
import { routes } from "../nelcota-modern-typescript/examples/routes.mts";
import type { RouteName } from "../nelcota-modern-typescript/examples/routes.mts";

test("the order request example validates the JSON before saving", async () => {
  const saved: CreateOrder[] = [];
  const save = async (order: CreateOrder) => {
    saved.push(order);
    return { id: "order-1" };
  };
  const request = (body: string) =>
    new Request("https://example.test/orders", { method: "POST", body });
  const malformed = await handleOrder(request("{"), save);
  assert.equal(malformed.status, 400);
  assert.deepEqual(await malformed.json(), { error: "Malformed JSON" });
  assert.equal((await handleOrder(request("{}"), save)).status, 400);
  assert.deepEqual(saved, []);

  const order = {
    customerId: "d84ddf57-0f9a-481b-a624-2ba5c6724aa7",
    items: [{ sku: "mug", qty: 2 }],
  };
  const created = await handleOrder(request(JSON.stringify(order)), save);
  assert.equal(created.status, 201);
  assert.deepEqual(await created.json(), { id: "order-1" });
  assert.deepEqual(saved, [order]);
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
