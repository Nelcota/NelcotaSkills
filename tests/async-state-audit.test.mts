import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium } from "playwright";
import type { Page, Route } from "playwright";
import { createExampleServer } from "../nelcota-async-state-audit/examples/site.mts";

declare global {
  interface Window {
    reportEarlierRequestHandled: (outcome: "success" | "error") => Promise<void>;
    reportPreparingReadHandled: () => Promise<void>;
    holdPreparingResult: () => Promise<void>;
    lastOrderSignal?: AbortSignal | null | undefined;
  }
}

async function holdPreparingJson(page: Page) {
  const parsed = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const handled = Promise.withResolvers<void>();
  await page.exposeFunction("holdPreparingResult", () => {
    parsed.resolve();
    return release.promise;
  });
  await page.exposeFunction("reportPreparingReadHandled", () => handled.resolve());
  await page.addInitScript(() => {
    const parseJson = Response.prototype.json;
    Response.prototype.json = async function () {
      const data = await parseJson.call(this);
      if (new URL(this.url).searchParams.get("status") === "preparing") {
        await window.holdPreparingResult();
        requestAnimationFrame(() => void window.reportPreparingReadHandled());
      }
      return data;
    };
  });
  return { parsed: parsed.promise, release: release.resolve, handled: handled.promise };
}

async function holdOrders(page: Page, matches: (params: URLSearchParams) => boolean = () => true) {
  const request = Promise.withResolvers<Route>();
  // Keep interception enabled while other matching requests may still be held.
  let intercepted = false;
  await page.route(
    (url) => url.pathname === "/api/orders" && matches(url.searchParams),
    (route) => {
      if (intercepted) return route.fallback();

      intercepted = true;
      request.resolve(route);
    },
  );
  return { arrived: request.promise };
}

test("orders example audits asynchronous states in Chromium", async (t) => {
  const executablePath = process.env.CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  t.after(() => browser.close());

  const server = createExampleServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const url = `http://127.0.0.1:${address.port}/`;

  await t.test("shows cold loading and keeps the filtered result visible on refresh", { timeout: 15_000 }, async (t) => {
    const page = await browser.newPage();
    t.after(() => page.close());
    const initial = await holdOrders(page);
    await page.goto(url);
    const initialRequest = await initial.arrived;

    assert.ok(await page.getByRole("progressbar", { name: "Loading orders…" }).isVisible());
    const hiddenList = page.getByRole("list", { includeHidden: true });
    assert.equal(await hiddenList.count(), 1);
    assert.ok(await hiddenList.isHidden());
    assert.equal(await page.getByRole("listitem", { includeHidden: true }).count(), 0);

    await initialRequest.continue();
    await page.getByRole("status").getByText("4 orders found.", { exact: true }).waitFor();
    assert.equal(await page.getByRole("listitem").count(), 4);
    assert.equal(await page.getByRole("progressbar").isVisible(), false);

    await page.getByRole("searchbox").fill("Alex");
    await page.getByRole("radio", { name: "Shipped" }).check();
    await page.getByRole("checkbox", { name: "Local pickup only" }).check();
    await page.getByRole("button", { name: "Apply filters" }).click();
    await page.getByText("#1026 · Alex Lee", { exact: true }).waitFor();
    const rows = page.getByRole("listitem");
    const filteredRows = ["#1026 · Alex Lee — Shipped, Pickup"];
    assert.deepEqual(await rows.allTextContents(), filteredRows);

    const refresh = await holdOrders(page);
    await page.getByRole("button", { name: "Refresh results" }).click();
    const refreshRequest = await refresh.arrived;
    assert.deepEqual(Object.fromEntries(new URL(refreshRequest.request().url()).searchParams), {
      q: "Alex", status: "shipped", pickup: "yes",
    });
    assert.ok(await page.getByRole("progressbar", { name: "Refreshing orders…" }).isVisible());
    assert.equal(await page.getByRole("list").getAttribute("aria-busy"), "true");
    assert.deepEqual(await rows.allTextContents(), filteredRows);

    await refreshRequest.fulfill({ json: [
      { id: "1026", customer: "Alex Lee", status: "Shipped", fulfillment: "Pickup" },
      { id: "1028", customer: "Alex Lee", status: "Shipped", fulfillment: "Pickup" },
    ] });
    await page.getByRole("status").getByText("2 orders found.", { exact: true }).waitFor();
    await page.getByRole("progressbar").waitFor({ state: "hidden" });
    assert.equal(await page.getByRole("list").getAttribute("aria-busy"), "false");
    assert.deepEqual(await rows.allTextContents(), [...filteredRows, "#1028 · Alex Lee — Shipped, Pickup"]);
  });

  await t.test("distinguishes empty results from failure and retries the same query", { timeout: 15_000 }, async (t) => {
    const page = await browser.newPage();
    t.after(() => page.close());
    await page.goto(url);
    await page.getByText("4 orders found.", { exact: true }).waitFor();

    const search = page.getByRole("searchbox");
    const apply = page.getByRole("button", { name: "Apply filters" });
    const retry = page.getByRole("button", { name: "Try again" });
    const status = page.getByRole("status");
    const rows = page.getByRole("listitem");
    const previousRows = await rows.allTextContents();
    assert.equal(previousRows.length, 4);

    const failedRefresh = await holdOrders(page);
    await page.getByRole("button", { name: "Refresh results" }).click();
    await (await failedRefresh.arrived).fulfill({ status: 503 });
    await status.getByText("Could not refresh orders. Showing previous results.", { exact: true }).waitFor();
    assert.deepEqual(await rows.allTextContents(), previousRows);
    assert.ok(await retry.isVisible());
    assert.equal(await page.getByRole("progressbar").isVisible(), false);
    assert.equal(await page.getByRole("list").getAttribute("aria-busy"), "false");

    await search.fill("unmatched customer");
    await apply.click();
    await status.getByText("No orders match your search and filters.", { exact: true }).waitFor();
    assert.equal(await retry.isVisible(), false);
    assert.equal(await page.getByRole("listitem").count(), 0);

    const failure = await holdOrders(page, (params) => params.get("q") === "1025");
    await search.fill("1025");
    await page.getByRole("radio", { name: "Shipped" }).check();
    await apply.click();
    const failedRequest = await failure.arrived;
    await failedRequest.fulfill({ status: 503 });
    await status.getByText("Could not load orders.", { exact: true }).waitFor();
    assert.ok(await retry.isVisible());
    assert.equal(await page.getByRole("listitem").count(), 0);

    await search.fill("Alex");
    await page.getByRole("radio", { name: "Preparing" }).check();
    const unapplied = page.getByText("Unapplied changes", { exact: true });
    assert.ok(await unapplied.isVisible());

    const recovery = await holdOrders(page);
    await retry.press("Enter");
    const retriedRequest = await recovery.arrived;
    assert.equal(retriedRequest.request().url(), failedRequest.request().url());
    assert.equal(await search.inputValue(), "Alex");
    assert.ok(await page.getByRole("radio", { name: "Preparing" }).isChecked());
    assert.ok(await page.getByRole("button", { name: "Refresh results" }).evaluate(
      (element) => element === document.activeElement,
    ));

    await retriedRequest.continue();
    await status.getByText("1 order found.", { exact: true }).waitFor();
    assert.deepEqual(await page.getByRole("listitem").allTextContents(), ["#1025 · Sam Chen — Shipped, Pickup"]);
    assert.equal(await retry.isVisible(), false);
    assert.equal(await page.getByRole("progressbar").isVisible(), false);
    assert.ok(await unapplied.isVisible());

    await apply.click();
    await page.getByText("#1024 · Alex Lee", { exact: true }).waitFor();
    assert.equal(await unapplied.isVisible(), false);
  });

  await t.test("keeps the last complete list when a successful response contains an invalid row", { timeout: 15_000 }, async (t) => {
    const page = await browser.newPage();
    t.after(() => page.close());
    await page.goto(url);
    const status = page.getByRole("status");
    await status.getByText("4 orders found.", { exact: true }).waitFor();
    const rows = page.getByRole("listitem");
    const original = await rows.allTextContents();

    const refresh = await holdOrders(page);
    await page.getByRole("button", { name: "Refresh results" }).click();
    await (await refresh.arrived).fulfill({ json: [
      { id: "1028", customer: "Alex Lee", status: "Shipped", fulfillment: "Pickup" },
      { customer: "Sam Chen", status: "Preparing", fulfillment: "Delivery" },
    ] });
    await page.getByRole("progressbar").waitFor({ state: "hidden" });
    assert.equal(await status.textContent(), "Could not refresh orders. Showing previous results.");
    assert.deepEqual(await rows.allTextContents(), original);
    assert.equal(await page.getByRole("list").getAttribute("aria-busy"), "false");

    const retry = await holdOrders(page);
    await page.getByRole("button", { name: "Try again" }).click();
    await (await retry.arrived).fulfill({ json: [] });
    await status.getByText("No orders match your search and filters.", { exact: true }).waitFor();
    assert.equal(await rows.count(), 0);
    assert.equal(await page.getByRole("button", { name: "Try again" }).isVisible(), false);

    const emptyRefresh = await holdOrders(page);
    await page.getByRole("button", { name: "Refresh results" }).click();
    const held = await emptyRefresh.arrived;
    assert.ok(await page.getByRole("progressbar", { name: "Refreshing orders…" }).isVisible());
    await held.fulfill({ contentType: "application/json", body: "{" });
    await status.getByText("Could not refresh orders. The previous search found no orders.", { exact: true }).waitFor();
    assert.equal(await rows.count(), 0);
    assert.ok(await page.getByRole("button", { name: "Try again" }).isVisible());
  });

  await t.test("ignores earlier failures while loading and earlier results after completion", { timeout: 15_000 }, async (t) => {
    const page = await browser.newPage();
    t.after(() => page.close());
    const earlierSuccess = Promise.withResolvers<void>();
    const earlierError = Promise.withResolvers<void>();
    await page.exposeFunction("reportEarlierRequestHandled", (outcome: "success" | "error") => {
      (outcome === "success" ? earlierSuccess : earlierError).resolve();
    });
    await page.addInitScript(() => {
      const fetchOrders = window.fetch;
      const afterContinuation = (outcome: "success" | "error") => {
        // The next frame runs after the application's continuation of the awaited operation.
        requestAnimationFrame(() => void window.reportEarlierRequestHandled(outcome));
      };
      window.fetch = async (...args) => {
        const response = await fetchOrders(...args);
        if (response.status === 503) afterContinuation("error");
        return response;
      };
      const parseJson = Response.prototype.json;
      Response.prototype.json = async function () {
        const data = await parseJson.call(this);
        if (new URL(this.url).searchParams.get("status") === "preparing") {
          afterContinuation("success");
        }
        return data;
      };
    });
    await page.goto(url);
    await page.getByText("4 orders found.", { exact: true }).waitFor();

    const older = await holdOrders(page, (params) => params.get("status") === "preparing");
    const failure = await holdOrders(page, (params) => params.get("q") === "Alex");
    const newer = await holdOrders(page, (params) => params.get("status") === "shipped");
    const apply = page.getByRole("button", { name: "Apply filters" });
    await page.getByRole("radio", { name: "Preparing" }).check();
    await apply.click();
    const olderRequest = await older.arrived;
    assert.ok(await page.getByRole("progressbar", { name: "Loading orders…" }).isVisible());
    assert.equal(await page.getByRole("listitem").count(), 0);

    const search = page.getByRole("searchbox");
    await search.fill("Alex");
    await apply.click();
    const failingRequest = await failure.arrived;

    await search.clear();
    await page.getByRole("radio", { name: "Shipped" }).check();
    await apply.click();
    const newerRequest = await newer.arrived;
    const status = page.getByRole("status");
    const progress = page.getByRole("progressbar", { name: "Loading orders…" });
    const retry = page.getByRole("button", { name: "Try again" });
    await failingRequest.fulfill({ status: 503 });
    await earlierError.promise;
    assert.ok(await progress.isVisible());
    assert.equal(await retry.isVisible(), false);
    assert.equal(await status.textContent(), "");

    await newerRequest.continue();
    await status.getByText("3 orders found.", { exact: true }).waitFor();
    const rows = page.getByRole("listitem");
    const shippedRows = [
      "#1025 · Sam Chen — Shipped, Pickup",
      "#1026 · Alex Lee — Shipped, Pickup",
      "#1027 · Alex Lee — Shipped, Delivery",
    ];
    assert.deepEqual(await rows.allTextContents(), shippedRows);

    await olderRequest.continue();
    await earlierSuccess.promise;
    assert.deepEqual(await rows.allTextContents(), shippedRows);
    assert.equal(await status.textContent(), "3 orders found.");
    assert.ok(await page.getByRole("radio", { name: "Shipped" }).isChecked());
    assert.equal(await search.inputValue(), "");
    assert.equal(await page.getByText("Unapplied changes", { exact: true }).isVisible(), false);
    assert.equal(await page.getByRole("progressbar").isVisible(), false);
  });

  await t.test("a delayed JSON continuation cannot replace the current error or retry target", { timeout: 15_000 }, async (t) => {
    const page = await browser.newPage();
    t.after(() => page.close());
    const delayed = await holdPreparingJson(page);

    await page.goto(url);
    const status = page.getByRole("status");
    await status.getByText("4 orders found.", { exact: true }).waitFor();
    const apply = page.getByRole("button", { name: "Apply filters" });
    await page.getByRole("radio", { name: "Preparing" }).check();
    await apply.click();
    await delayed.parsed;

    const failure = await holdOrders(page, (params) => params.get("status") === "shipped");
    await page.getByRole("radio", { name: "Shipped" }).check();
    await apply.click();
    const failed = await failure.arrived;
    await failed.fulfill({ status: 503 });
    await status.getByText("Could not load orders.", { exact: true }).waitFor();

    delayed.release();
    await delayed.handled;
    assert.equal(await status.textContent(), "Could not load orders.");
    assert.equal(await page.getByRole("listitem").count(), 0);
    assert.equal(await page.getByRole("progressbar").isVisible(), false);
    const retry = await holdOrders(page);
    await page.getByRole("button", { name: "Try again" }).click();
    const retried = await retry.arrived;
    assert.equal(retried.request().url(), failed.request().url());
    await retried.continue();
    await status.getByText("3 orders found.", { exact: true }).waitFor();
  });

  await t.test("cancel invalidates a parsed result and retry uses a fresh signal", { timeout: 15_000 }, async (t) => {
    const page = await browser.newPage();
    t.after(() => page.close());
    const delayed = await holdPreparingJson(page);
    await page.addInitScript(() => {
      const fetchOrders = window.fetch;
      window.fetch = (url, options) => {
        window.lastOrderSignal = options?.signal;
        return fetchOrders(url, options);
      };
    });
    await page.goto(url);
    const status = page.getByRole("status");
    const cancel = page.getByRole("button", { name: "Cancel" });
    const retry = page.getByRole("button", { name: "Try again" });
    await status.getByText("4 orders found.", { exact: true }).waitFor();
    await page.getByRole("radio", { name: "Preparing" }).check();
    await page.getByRole("button", { name: "Apply filters" }).click();
    await delayed.parsed;
    await cancel.press("Enter");
    assert.equal(await page.evaluate(() => window.lastOrderSignal?.aborted), true);
    assert.ok(await retry.evaluate((element) => element === document.activeElement));
    delayed.release();
    await delayed.handled;
    assert.equal(await status.textContent(), "Loading canceled.");
    assert.equal(await page.getByRole("listitem").count(), 0);
    assert.equal(await page.getByRole("progressbar").isVisible(), false);
    await retry.press("Enter");
    await status.getByText("1 order found.", { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => window.lastOrderSignal?.aborted), false);

    const warm = await holdOrders(page);
    await page.getByRole("button", { name: "Refresh results" }).click();
    const held = await warm.arrived;
    const aborted = page.waitForEvent("requestfailed", (request) => request === held.request());
    await cancel.click();
    await aborted;
    assert.equal(await status.textContent(), "Refresh canceled. Showing previous results.");
    assert.equal(await page.getByRole("list").getAttribute("aria-busy"), "false");
    assert.deepEqual(await page.getByRole("listitem").allTextContents(), ["#1024 · Alex Lee — Preparing, Delivery"]);
    assert.ok(await retry.isVisible());
  });

  await t.test("keeps the latest read when the user returns to a pending filter", { timeout: 15_000 }, async (t) => {
    const page = await browser.newPage();
    t.after(() => page.close());
    const handledReads = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
    let handledCount = 0;
    await page.exposeFunction("reportPreparingReadHandled", () => {
      handledReads[handledCount++]?.resolve();
    });
    await page.addInitScript(() => {
      const parseJson = Response.prototype.json;
      Response.prototype.json = async function () {
        const data = await parseJson.call(this);
        if (new URL(this.url).searchParams.get("status") === "preparing") {
          // The next frame runs after the application's continuation of the awaited JSON.
          requestAnimationFrame(() => void window.reportPreparingReadHandled());
        }
        return data;
      };
    });

    const firstPreparing = Promise.withResolvers<Route>();
    let preparingReads = 0;
    await page.route(
      (url) => url.pathname === "/api/orders" && url.searchParams.get("status") === "preparing",
      (route) => {
        preparingReads += 1;
        if (preparingReads === 1) return firstPreparing.resolve(route);

        return route.fulfill({ json: [
          { id: "1024", customer: "Alex Lee", status: "Preparing", fulfillment: "Delivery" },
          { id: "1029", customer: "Sam Chen", status: "Preparing", fulfillment: "Pickup" },
        ] });
      },
    );
    await page.goto(url);
    await page.getByText("4 orders found.", { exact: true }).waitFor();

    const apply = page.getByRole("button", { name: "Apply filters" });
    const preparing = page.getByRole("radio", { name: "Preparing" });
    const status = page.getByRole("status");
    const rows = page.getByRole("listitem");
    await preparing.check();
    await apply.click();
    const firstRequest = await firstPreparing.promise;

    await page.getByRole("radio", { name: "Shipped" }).check();
    await apply.click();
    await status.getByText("3 orders found.", { exact: true }).waitFor();

    await preparing.check();
    await apply.click();
    await status.getByText("2 orders found.", { exact: true }).waitFor();
    await handledReads[0]?.promise;
    const latestRows = [
      "#1024 · Alex Lee — Preparing, Delivery",
      "#1029 · Sam Chen — Preparing, Pickup",
    ];
    assert.deepEqual(await rows.allTextContents(), latestRows);
    assert.equal(preparingReads, 2);

    await firstRequest.continue();
    await handledReads[1]?.promise;
    assert.deepEqual(await rows.allTextContents(), latestRows);
    assert.equal(await status.textContent(), "2 orders found.");
    assert.ok(await preparing.isChecked());
    assert.equal(await page.getByText("Unapplied changes", { exact: true }).isVisible(), false);
    assert.equal(await page.getByRole("progressbar").isVisible(), false);
  });
});
