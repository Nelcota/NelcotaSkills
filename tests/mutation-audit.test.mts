import assert from "node:assert/strict";
import type { IncomingMessage, RequestListener, Server } from "node:http";
import { Readable } from "node:stream";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { chromium } from "playwright";
import type { Browser, Page, Request, Route } from "playwright";
import { createExampleServer } from "../nelcota-mutation-audit/examples/site.mts";

interface Task {
  id: string;
  title: string;
  done: boolean;
}

async function startSite(t: TestContext) {
  const server = createExampleServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const url = `http://127.0.0.1:${address.port}/`;

  return {
    server,
    url,
    async tasks(): Promise<Task[]> {
      const response = await fetch(new URL("api/tasks", url));
      return await response.json() as Task[];
    },
  };
}

async function openTasks(browser: Browser, t: TestContext, url: string, options: { clock?: boolean } = {}) {
  const page = await browser.newPage();
  t.after(() => page.close());
  if (options.clock) await page.clock.install();
  await page.goto(url);
  await page.getByText("3 open tasks", { exact: true }).waitFor();
  return page;
}

/** Holds the first write that matches, and lets later ones through. */
async function holdWrite(page: Page, method: string) {
  const request = Promise.withResolvers<Route>();
  let intercepted = false;
  await page.route(
    (url) => url.pathname.startsWith("/api/tasks/"),
    (route) => {
      if (intercepted || route.request().method() !== method) return route.fallback();

      intercepted = true;
      request.resolve(route);
    },
  );
  return { arrived: request.promise };
}

/**
 * Holds the first PATCH at the server once its body arrives, so it can be applied
 * after later saves, and records the bodies of the saves the server applies.
 */
function holdFirstSaveOnServer(server: Server) {
  const [handle] = server.listeners("request") as RequestListener[];
  assert.ok(handle);
  server.removeAllListeners("request");
  const arrived = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const applied: string[] = [];
  let saves = 0;

  server.on("request", (request: IncomingMessage, response) => {
    if (request.method !== "PATCH") return void handle(request, response);

    const first = ++saves === 1;
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", async () => {
      const body = Buffer.concat(chunks);
      if (first) {
        arrived.resolve();
        await release.promise;
      }
      // The page may have aborted the request by now, so replay the buffered body.
      const { method, url, headers } = request;
      const replay = Object.assign(Readable.from([body]), { method, url, headers });
      await handle(replay as unknown as IncomingMessage, response);
      applied.push(body.toString("utf8"));
    });
  });
  return { arrived: arrived.promise, release: () => release.resolve(), applied };
}

async function waitUntil(condition: () => boolean | Promise<boolean>) {
  for (let attempt = 0; attempt < 50 && !(await condition()); attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

function recordWrites(page: Page, method: string) {
  const writes: Request[] = [];
  page.on("request", (request) => {
    if (request.method() === method) writes.push(request);
  });
  return writes;
}

/** Logs PATCH requests and their completions in the order the browser reports them. */
function recordWriteOrder(page: Page) {
  const events: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "PATCH") events.push(`request ${request.postData()}`);
  });
  page.on("requestfinished", (request) => {
    if (request.method() === "PATCH") events.push(`finished ${request.postData()}`);
  });
  return events;
}

/**
 * Sends one more request from the page and waits for its response. The browser
 * reports requests in the order the page starts them, so a request the page
 * started earlier has been recorded once this returns.
 */
async function flushRequests(page: Page) {
  await page.evaluate(async () => {
    await (await fetch("/api/tasks")).text();
  });
}

function titles(page: Page) {
  return page.getByRole("listitem").locator(".title").allTextContents();
}

function isFocused(page: Page, name: string) {
  return page.getByRole("button", { name, exact: true }).evaluate((element) => element === document.activeElement);
}

test("tasks example audits mutations in Chromium", async (t) => {
  const executablePath = process.env.CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  t.after(() => browser.close());

  await t.test("rolls back an optimistic save that fails", { timeout: 15_000 }, async (t) => {
    const site = await startSite(t);
    const page = await openTasks(browser, t, site.url);
    const save = await holdWrite(page, "PATCH");

    const passport = page.getByRole("checkbox", { name: "Renew passport" });
    const row = page.getByRole("listitem").filter({ has: passport });
    await passport.check();
    const request = await save.arrived;
    assert.deepEqual(request.request().postDataJSON(), { done: true });
    assert.ok(await passport.isChecked());
    assert.equal(await page.locator("#open-count").textContent(), "2 open tasks");
    assert.equal(await row.getAttribute("aria-busy"), "true");

    await request.fulfill({ status: 503 });
    await page.getByRole("alert").getByText("Could not update “Renew passport”. Try again.").waitFor();
    assert.equal(await passport.isChecked(), false);
    assert.equal(await page.locator("#open-count").textContent(), "3 open tasks");
    assert.equal(await row.getAttribute("aria-busy"), "false");
    assert.ok(await passport.evaluate((element) => element === document.activeElement));
    assert.equal((await site.tasks()).find((task) => task.id === "1")?.done, false);
  });

  await t.test("saves the latest choice after the pending save settles", { timeout: 15_000 }, async (t) => {
    const site = await startSite(t);
    const page = await openTasks(browser, t, site.url);
    const writes = recordWrites(page, "PATCH");
    const order = recordWriteOrder(page);
    const first = await holdWrite(page, "PATCH");

    const passport = page.getByRole("checkbox", { name: "Renew passport" });
    await passport.check();
    const firstRequest = await first.arrived;
    await passport.uncheck();
    await flushRequests(page);
    assert.equal(writes.length, 1);
    assert.equal(await page.locator("#open-count").textContent(), "3 open tasks");

    const followUp = page.waitForRequest((request) => request.method() === "PATCH" && request !== firstRequest.request());
    await firstRequest.continue();
    assert.deepEqual((await followUp).postDataJSON(), { done: false });
    await page.locator("li[aria-busy=\"false\"]").filter({ has: passport }).waitFor();

    assert.deepEqual(writes.map((request) => request.postDataJSON()), [{ done: true }, { done: false }]);
    // Racing writes would start the second save before the first one finished.
    assert.deepEqual(order, [
      'request {"done":true}',
      'finished {"done":true}',
      'request {"done":false}',
      'finished {"done":false}',
    ]);
    assert.equal(await passport.isChecked(), false);
    // An empty alert is hidden, so read it by id.
    assert.equal(await page.locator("#error").textContent(), "");
    assert.equal((await site.tasks()).find((task) => task.id === "1")?.done, false);
  });

  await t.test("resumes a save that a delete interrupted when the delete is undone", { timeout: 15_000 }, async (t) => {
    const site = await startSite(t);
    const page = await openTasks(browser, t, site.url, { clock: true });
    const writes = recordWrites(page, "PATCH");
    const first = await holdWrite(page, "PATCH");

    const passport = page.getByRole("checkbox", { name: "Renew passport" });
    await passport.check();
    const firstRequest = await first.arrived;
    await passport.uncheck();
    await page.getByRole("button", { name: "Delete Renew passport" }).click();

    const firstSaved = page.waitForResponse((response) => response.request() === firstRequest.request());
    await firstRequest.continue();
    await firstSaved;
    // Role locators skip the hidden row while the delete waits, so match it by text.
    await page.locator("li[hidden][aria-busy=\"false\"]", { hasText: "Renew passport" }).waitFor({ state: "attached" });
    await flushRequests(page);
    assert.equal(writes.length, 1);

    const followUp = page.waitForRequest((request) => request.method() === "PATCH" && request !== firstRequest.request());
    await page.getByRole("button", { name: "Undo" }).click();
    assert.deepEqual((await followUp).postDataJSON(), { done: false });
    await page.locator("li[aria-busy=\"false\"]").filter({ has: passport }).waitFor();

    assert.equal(await passport.isChecked(), false);
    assert.equal(await page.locator("#open-count").textContent(), "3 open tasks");
    assert.equal((await site.tasks()).find((task) => task.id === "1")?.done, false);
  });

  await t.test("undo restores a deleted task without sending the delete", { timeout: 15_000 }, async (t) => {
    const site = await startSite(t);
    const page = await openTasks(browser, t, site.url, { clock: true });
    const deletes = recordWrites(page, "DELETE");
    const original = await titles(page);

    await page.getByRole("button", { name: "Delete Renew passport" }).click();
    await page.getByRole("status").getByText("Deleted “Renew passport”.").waitFor();
    assert.deepEqual(await titles(page), original.slice(1));
    assert.equal(await page.locator("#open-count").textContent(), "2 open tasks");
    assert.ok(await isFocused(page, "Undo"));

    await page.getByRole("button", { name: "Undo" }).click();
    await page.getByRole("status").getByText("Restored “Renew passport”.").waitFor();
    assert.deepEqual(await titles(page), original);
    assert.equal(await page.locator("#open-count").textContent(), "3 open tasks");
    assert.ok(await isFocused(page, "Delete Renew passport"));

    await page.clock.runFor(10_000);
    await flushRequests(page);
    assert.equal(deletes.length, 0);
    assert.equal((await site.tasks()).length, 4);
  });

  await t.test("restores a task when its delete fails, then deletes it on retry", { timeout: 15_000 }, async (t) => {
    const site = await startSite(t);
    const page = await openTasks(browser, t, site.url, { clock: true });
    const original = await titles(page);
    const failing = await holdWrite(page, "DELETE");

    await page.getByRole("button", { name: "Delete Pay electricity bill" }).click();
    await page.clock.runFor(5_000);
    const request = await failing.arrived;
    assert.equal(await page.getByRole("button", { name: "Undo" }).isVisible(), false);
    assert.ok(await page.getByRole("heading", { name: "To do" }).evaluate(
      (element) => element === document.activeElement,
    ));

    await request.fulfill({ status: 503 });
    await page.getByRole("alert").getByText("Could not delete “Pay electricity bill”. The task was restored.").waitFor();
    assert.deepEqual(await titles(page), original);
    assert.equal(await page.locator("#open-count").textContent(), "3 open tasks");

    const committed = page.waitForResponse((response) => response.request().method() === "DELETE");
    await page.getByRole("button", { name: "Delete Pay electricity bill" }).click();
    await page.clock.runFor(5_000);
    assert.equal((await committed).status(), 204);
    await page.getByRole("listitem").nth(2).getByText("Return library books").waitFor();
    assert.deepEqual(await titles(page), original.filter((title) => title !== "Pay electricity bill"));
    assert.equal(await page.locator("#open-count").textContent(), "2 open tasks");
    assert.deepEqual((await site.tasks()).map((task) => task.title), await titles(page));
  });

  await t.test("keeps quiet about a failed save on a hidden task and resends it on undo", { timeout: 15_000 }, async (t) => {
    const site = await startSite(t);
    const page = await openTasks(browser, t, site.url, { clock: true });
    const first = await holdWrite(page, "PATCH");

    const passport = page.getByRole("checkbox", { name: "Renew passport" });
    await passport.check();
    const failing = await first.arrived;
    await page.getByRole("button", { name: "Delete Renew passport" }).click();
    await failing.fulfill({ status: 503 });
    await page.locator("li[hidden][aria-busy=\"false\"]", { hasText: "Renew passport" }).waitFor({ state: "attached" });
    // An empty alert is hidden, so read it by id.
    assert.equal(await page.locator("#error").textContent(), "");

    const retry = page.waitForRequest((request) => request.method() === "PATCH" && request !== failing.request());
    await page.getByRole("button", { name: "Undo" }).click();
    assert.deepEqual((await retry).postDataJSON(), { done: true });
    await page.locator("li[aria-busy=\"false\"]").filter({ has: passport }).waitFor();
    assert.ok(await passport.isChecked());
    assert.equal((await site.tasks()).find((task) => task.id === "1")?.done, true);
  });

  await t.test("sends a choice that is still saving when the user leaves the page", { timeout: 15_000 }, async (t) => {
    const site = await startSite(t);
    const page = await openTasks(browser, t, site.url);
    const first = await holdWrite(page, "PATCH");

    await page.getByRole("checkbox", { name: "Renew passport" }).check();
    await first.arrived;
    await page.goto("about:blank");

    // The held save never reaches the server, so only the keepalive save can set the task.
    let done = false;
    for (let attempt = 0; attempt < 50 && !done; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      done = (await site.tasks()).find((task) => task.id === "1")?.done === true;
    }
    assert.ok(done);
  });

  await t.test("keeps the last choice when the user leaves while an earlier save is pending", { timeout: 15_000 }, async (t) => {
    const site = await startSite(t);
    const firstSave = holdFirstSaveOnServer(site.server);
    const page = await openTasks(browser, t, site.url);

    const passport = page.getByRole("checkbox", { name: "Renew passport" });
    await passport.check();
    await firstSave.arrived;
    await passport.uncheck();
    await page.goto("about:blank");

    // The keepalive save carries the last choice and lands before the held one.
    await waitUntil(() => firstSave.applied.length === 1);
    assert.deepEqual(firstSave.applied, ['{"done":false}']);
    firstSave.release();
    await waitUntil(() => firstSave.applied.length === 2);
    assert.deepEqual(firstSave.applied, ['{"done":false}', '{"done":true}']);
    assert.equal((await site.tasks()).find((task) => task.id === "1")?.done, false);
  });

  await t.test("sends a pending delete when the user leaves the page", { timeout: 15_000 }, async (t) => {
    const site = await startSite(t);
    const page = await openTasks(browser, t, site.url);

    await page.getByRole("button", { name: "Delete Book dentist" }).click();
    await page.getByRole("status").getByText("Deleted “Book dentist”.").waitFor();
    await page.goto("about:blank");

    // The keepalive request can reach the server after navigation finishes.
    let remaining = await site.tasks();
    for (let attempt = 0; attempt < 50 && remaining.some((task) => task.id === "2"); attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      remaining = await site.tasks();
    }
    assert.deepEqual(remaining.map((task) => task.id), ["1", "3", "4"]);
  });
});
