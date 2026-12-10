import { setTimeout as delay } from "node:timers/promises";
import type { BrowserContext } from "playwright";

export type SubmissionMock = {
  status: number;
  body: unknown;
  hold?: boolean;
};

const readMethods = new Set(["GET", "HEAD", "OPTIONS"]);

export async function interceptSubmissions(
  context: BrowserContext,
  endpoint: URL,
  mock: SubmissionMock,
) {
  const first = Promise.withResolvers<true>();
  const delivered = Promise.withResolvers<true>();
  const gate = Promise.withResolvers<void>();
  let posts = 0;
  let blockedWrites = 0;

  function release() {
    gate.resolve();
  }

  if (!mock.hold) release();

  await context.route("**/*", async (route) => {
    const request = route.request();
    const method = request.method();

    if (readMethods.has(method)) {
      await route.continue();
      return;
    }

    const url = new URL(request.url());
    if (method !== "POST" || url.origin !== endpoint.origin || url.pathname !== endpoint.pathname) {
      blockedWrites++;
      await route.abort();
      return;
    }

    posts++;
    first.resolve(true);
    await gate.promise;
    await route.fulfill({
      status: mock.status,
      contentType: "application/json",
      body: JSON.stringify(mock.body),
    });
    delivered.resolve(true);
  });

  return {
    release,
    counts: () => ({ posts, blockedWrites }),
    waitForFirst: (timeout: number) => Promise.race([
      first.promise,
      delay(timeout, false, { ref: false }),
    ]),
    waitForDelivery: (timeout: number) => Promise.race([
      delivered.promise,
      delay(timeout, false, { ref: false }),
    ]),
  };
}
