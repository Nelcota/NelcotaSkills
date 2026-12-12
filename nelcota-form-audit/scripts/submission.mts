import { setTimeout as delay } from "node:timers/promises";
import { isDeepStrictEqual } from "node:util";
import type { Locator, Page, Request } from "playwright";
import { coversUrl } from "./plan.mts";

export type SubmissionMock = {
  status: number;
  body: unknown;
  hold?: boolean;
};

export async function captureActivations(page: Page) {
  const activations = new Map<number, number>();
  let next = 0;
  await page.exposeBinding("__nelcotaFormActivation", ({ frame }, token: number, time: number) => {
    if (frame === page.mainFrame()) activations.set(token, time);
  });

  return async <T,>(target: Locator, event: "click" | "keydown", action: () => Promise<T>) => {
    const token = ++next;
    const listener = await target.evaluateHandle(
      (element, { event, token }) => {
        const abort = new AbortController();
        window.addEventListener(
          event,
          (input) => {
            if (!input.isTrusted || !input.composedPath().includes(element)) return;
            if (input instanceof KeyboardEvent && (input.key !== "Enter" || input.isComposing))
              return;
            abort.abort();
            // Both this timestamp and the network request start use the browser's epoch clock.
            Reflect.get(window, "__nelcotaFormActivation")(
              token,
              performance.timeOrigin + input.timeStamp,
            );
          },
          { capture: true, signal: abort.signal },
        );
        return abort;
      },
      { event, token },
    );
    try {
      const result = await action();
      const deadline = performance.now() + 100;
      while (!activations.has(token) && performance.now() < deadline) await delay(5);
      return { result, time: activations.get(token) ?? null };
    } finally {
      activations.delete(token);
      // A native submission can destroy the document containing the listener.
      await listener.evaluate((abort) => abort.abort()).catch(() => {});
      await listener.dispose();
    }
  };
}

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
  page: Page,
  endpoint: URL,
  mock: SubmissionMock,
  expectedJson?: Record<string, unknown>,
  subsequentMock = mock,
  ignoreWrites: readonly string[] = [],
) {
  const context = page.context();
  const session = await context.newCDPSession(page);
  const networkStarts = new Map<string, number[]>();
  const routed = new Map<string, number>();
  session.on(
    "Network.requestWillBeSent",
    ({
      wallTime,
      request,
    }: {
      wallTime: number;
      request: {
        method: string;
        url: string;
      };
    }) => {
      if (readMethods.has(request.method)) return;
      const key = `${request.method} ${request.url}`;
      const starts = networkStarts.get(key) ?? [];
      starts.push(wallTime * 1000);
      networkStarts.set(key, starts);
    },
  );
  await session.send("Network.enable");

  function requestStart(request: Request): () => number | undefined {
    // Request.timing() has no start time while Chromium is holding the route.
    // Match the network and route events in order for the same method and URL.
    try {
      if (request.frame().page() !== page) return () => undefined;
    } catch {
      return () => undefined;
    }
    const key = `${request.method()} ${request.url()}`;
    const index = routed.get(key) ?? 0;
    routed.set(key, index + 1);
    return () => networkStarts.get(key)?.[index];
  }

  const posts: {
    time: () => number | undefined;
    release: () => void;
    waitForDelivery(timeout: number): Promise<boolean>;
    json?: ReturnType<typeof checkJson>;
  }[] = [];
  const blockedWrites: (() => number | undefined)[] = [];
  let ignoredWrites = 0;
  let navigations = 0;
  let pageNavigations = 0;
  let armed = false;
  let finished = false;

  await context.route("**/*", async (route) => {
    const request = route.request();
    const method = request.method();

    if (readMethods.has(method)) {
      // A redirect or GET form after the page loaded replaces the page that shows the response.
      if (armed && request.isNavigationRequest()) {
        try {
          if (request.frame() === page.mainFrame()) pageNavigations++;
        } catch {}
      }
      await route.continue();
      return;
    }

    const time = requestStart(request);
    const url = new URL(request.url());
    const submission =
      method === "POST" && url.origin === endpoint.origin && url.pathname === endpoint.pathname;
    // A native form submission navigates the page and cannot render a mocked JSON response.
    const navigation = request.isNavigationRequest();
    // Only the audited page counts: a widget frame that posts on its own leaves the page in place.
    if (armed && navigation) {
      try {
        if (request.frame() === page.mainFrame()) navigations++;
      } catch {}
    }
    if (!submission && ignoreWrites.some((prefix) => coversUrl(prefix, url.href))) {
      ignoredWrites++;
      await route.abort();
      return;
    }
    if (!submission) {
      blockedWrites.push(time);
      await route.abort();
      return;
    }

    const response = posts.length === 0 ? mock : subsequentMock;
    const gate = Promise.withResolvers<void>();
    const delivered = Promise.withResolvers<boolean>();
    posts.push({
      time,
      release: () => gate.resolve(),
      waitForDelivery: (timeout) =>
        Promise.race([delivered.promise, delay(timeout, false, { ref: false })]),
      ...(expectedJson && { json: checkJson(request, expectedJson) }),
    });
    // Holding a navigation would also block every page read until the release.
    if (!response.hold || finished || navigation) gate.resolve();
    await gate.promise;
    try {
      await route.fulfill({
        status: response.status,
        contentType: "application/json",
        body: JSON.stringify(response.body),
      });
      delivered.resolve(true);
    } catch {
      delivered.resolve(false);
    }
  });

  return {
    release() {
      finished = true;
      for (const post of posts) post.release();
    },
    counts(since?: number) {
      const selected =
        since === undefined ? posts : posts.filter(({ time }) => (time() ?? -Infinity) >= since);
      return {
        posts: selected.length,
        blockedWrites:
          since === undefined
            ? blockedWrites.length
            : blockedWrites.filter((time) => (time() ?? -Infinity) >= since).length,
        ...(expectedJson && { jsonChecks: selected.flatMap(({ json }) => (json ? [json] : [])) }),
        ...(ignoreWrites.length > 0 && since === undefined && { ignoredWrites }),
      };
    },
    // Counts navigations of the loaded page, after the initial load.
    arm() {
      armed = true;
    },
    navigations: () => navigations,
    pageNavigations: () => pageNavigations,
    unattributed() {
      return {
        posts: posts.filter(({ time }) => time() === undefined).length,
        blockedWrites: blockedWrites.filter((time) => time() === undefined).length,
      };
    },
    async waitForPost(since: number | null, timeout: number) {
      if (since === null) return undefined;
      const deadline = performance.now() + timeout;
      for (;;) {
        const post = posts.find(({ time }) => (time() ?? -Infinity) >= since);
        if (post || performance.now() >= deadline) return post;
        await delay(15);
      }
    },
  };
}
