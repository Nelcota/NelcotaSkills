import { setTimeout as delay } from "node:timers/promises";
import { isDeepStrictEqual } from "node:util";
import type { BrowserContext, Request } from "playwright";

export type SubmissionMock = {
  status: number;
  body: unknown;
  hold?: boolean;
};

const readMethods = new Set(["GET", "HEAD", "OPTIONS"]);

function checkJson(request: Request, expected: Record<string, unknown>) {
  const mediaType = request.headers()["content-type"]?.split(";")[0]?.trim().toLowerCase();
  if (mediaType !== "application/json" && !mediaType?.endsWith("+json")) {
    return { passed: false, reason: "unexpected-content-type" };
  }

  let body: unknown;
  try {
    body = JSON.parse(request.postData() ?? "");
  } catch {
    return { passed: false, reason: "invalid-json" };
  }
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    return { passed: false, reason: "expected-json-object" };
  }

  const missing: string[] = [];
  const mismatched: string[] = [];
  const actual = body as Record<string, unknown>;
  for (const [field, value] of Object.entries(expected)) {
    if (!Object.hasOwn(actual, field)) missing.push(field);
    else if (!isDeepStrictEqual(actual[field], value)) mismatched.push(field);
  }
  return { passed: missing.length === 0 && mismatched.length === 0, missing, mismatched };
}

export async function interceptSubmissions(
  context: BrowserContext,
  endpoint: URL,
  mock: SubmissionMock,
  expectedJson?: Record<string, unknown>,
) {
  const first = Promise.withResolvers<true>();
  const delivered = Promise.withResolvers<true>();
  const gate = Promise.withResolvers<void>();
  let posts = 0;
  let blockedWrites = 0;
  const jsonChecks: ReturnType<typeof checkJson>[] = [];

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
    if (expectedJson) jsonChecks.push(checkJson(request, expectedJson));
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
    counts: () => ({ posts, blockedWrites, ...(expectedJson && { jsonChecks: [...jsonChecks] }) }),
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
