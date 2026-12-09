import type { Browser, BrowserContextOptions, Page, Request, Response } from "playwright";
import { routePattern } from "./generated-routes.mts";

const maxJsonBytes = 2_000_000;
const maxResponses = 100;
const jsonType = /^(?:application\/json|application\/[\w.+-]+\+json)(?:\s*;|$)/i;
const urlFields = ["url", "href", "path", "permalink"];

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function parseBody(body: Buffer): unknown {
  try {
    return JSON.parse(body.toString("utf8"));
  } catch {
    return undefined;
  }
}

function* records(value: unknown, depth = 0): Generator<Record<string, unknown>> {
  if (depth > 8) return;

  if (Array.isArray(value)) {
    for (const item of value) {
      yield* records(item, depth + 1);
    }

    return;
  }

  if (!record(value)) return;

  yield value;

  for (const child of Object.values(value)) {
    yield* records(child, depth + 1);
  }
}

function* collectionRows(
  value: unknown,
  name: string,
  depth = 0,
): Generator<Record<string, unknown>> {
  if (depth > 4) return;

  if (Array.isArray(value)) {
    for (const item of value) {
      if (!record(item)) continue;

      yield item;
    }

    return;
  }

  if (!record(value)) return;

  for (const key of new Set([name, "data", "items", "results", "records"])) {
    yield* collectionRows(value[key], name, depth + 1);
  }
}

function parameterSegment(value: unknown) {
  const text = typeof value === "number" && Number.isSafeInteger(value) ? String(value) : value;
  if (
    typeof text === "string" &&
    text.length > 0 &&
    text.length <= 250 &&
    text === text.trim() &&
    text.isWellFormed() &&
    text !== "." &&
    text !== ".." &&
    !/[\/\\\u0000-\u001f]/.test(text)
  )
    return encodeURIComponent(text);
}

export function runtimeRoutes(
  base: URL,
  patterns: string[],
  matches: (path: string) => boolean,
  add: (url: string) => void,
) {
  const collections = patterns.flatMap((pattern) => {
    const parameter = /^(\/.+)\/\[([\w-]+)\]$/.exec(pattern);
    if (!parameter?.[1] || !parameter[2]) return [];
    return [{ scope: routePattern(parameter[1]), name: parameter[2] }];
  });
  let limited = false;

  function addUrl(value: unknown) {
    if (typeof value !== "string" || !/^(?:\/(?!\/)|https?:\/\/)/i.test(value)) return false;
    const url = URL.parse(value, base);
    if (
      !url ||
      url.origin !== base.origin ||
      url.username ||
      url.password ||
      !matches(url.pathname)
    )
      return false;
    add(url.href);
    return true;
  }

  function collectionScope(endpoint: URL) {
    // Match collection paths such as /api/products or /api/v1/teams/core/members to the page prefix.
    const scope = endpoint.pathname.replace(/^\/api(?:\/v\d+)?(?=\/)/, "").replace(/\/$/, "");
    let decoded: string;
    try {
      decoded = decodeURI(scope);
    } catch {
      return;
    }
    const matching = collections.filter(({ scope }) => scope.test(decoded));
    if (matching.length) return { path: scope, key: decoded.split("/").at(-1) ?? "", matching };
  }

  function fromResponse(payload: unknown, scope: ReturnType<typeof collectionScope>) {
    for (const item of records(payload)) {
      for (const field of urlFields) addUrl(item[field]);
    }

    if (!scope) return;
    for (const collection of scope.matching) {
      for (const item of collectionRows(payload, scope.key)) {
        if (urlFields.some((field) => addUrl(item[field]))) continue;
        const value = parameterSegment(item[collection.name]);
        if (value) addUrl(`${scope.path}/${value}`);
      }
    }
  }

  function withinSize(size: number) {
    if (!(size > maxJsonBytes)) return true;
    limited = true;
    return false;
  }

  return {
    get limited() {
      return limited;
    },
    observe(page: Page) {
      type Candidate = { response: Response; scope: ReturnType<typeof collectionScope> };
      const pending = new WeakMap<Request, Candidate>();
      const completed: Candidate[] = [];
      const onResponse = (response: Response) => {
        const request = response.request();
        const endpoint = URL.parse(response.url());
        if (
          endpoint?.origin !== base.origin ||
          request.method() !== "GET" ||
          !["fetch", "xhr"].includes(request.resourceType()) ||
          !response.ok()
        )
          return;

        const headers = response.headers();
        if (
          !jsonType.test(headers["content-type"] ?? "") ||
          !withinSize(Number(headers["content-length"]))
        )
          return;
        pending.set(request, { response, scope: collectionScope(endpoint) });
      };
      const onFinished = (request: Request) => {
        const candidate = pending.get(request);
        if (!candidate) return;
        pending.delete(request);

        if (completed.length === maxResponses) {
          limited = true;
          const lowerPriority = candidate.scope ? completed.findIndex(({ scope }) => !scope) : -1;
          if (lowerPriority < 0) return;
          completed.splice(lowerPriority, 1);
        }
        completed.push(candidate);
      };
      page.on("response", onResponse);
      page.on("requestfinished", onFinished);

      return async () => {
        page.off("response", onResponse);
        page.off("requestfinished", onFinished);
        if (URL.parse(page.url())?.origin !== base.origin) return;
        for (const { response, scope } of completed) {
          try {
            const body = await response.body();
            if (withinSize(body.length)) fromResponse(parseBody(body), scope);
          } catch {
            // The frame can disappear before Chromium returns the completed body.
          }
        }
      };
    },
    async index(browser: Browser, options: BrowserContextOptions) {
      const context = await browser.newContext(options);
      try {
        const response = await context.request.get(
          new URL("/.well-known/screen-sheet.json", base).href,
          {
            headers: { Accept: "application/json" },
            maxRedirects: 0,
            timeout: 5_000,
          },
        );
        const headers = response.headers();
        if (!response.ok() || !jsonType.test(headers["content-type"] ?? "")) return;
        if (!withinSize(Number(headers["content-length"]))) return;
        const data = await response.body();
        if (!withinSize(data.length)) return;
        const body = parseBody(data);
        if (record(body) && Array.isArray(body.urls)) for (const url of body.urls) addUrl(url);
      } catch {
        // The route index is optional. Browser discovery can still find runtime URLs.
      } finally {
        await context.close();
      }
    },
  };
}
