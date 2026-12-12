import type { Browser, BrowserContextOptions, Page, Request, Response } from "playwright";
import { createRuntimeRouteInference, runtimeIndexUrls } from "./runtime-route-inference.mts";

const maxJsonBytes = 2_000_000;
const maxResponses = 100;
const jsonType = /^(?:application\/json|application\/[\w.+-]+\+json)(?:\s*;|$)/i;

function parseBody(body: Buffer): unknown {
  try {
    return JSON.parse(body.toString("utf8"));
  } catch {
    return undefined;
  }
}

export function runtimeRoutes(
  base: URL,
  patterns: string[],
  matches: (path: string) => boolean,
  add: (url: string, origin: "runtime" | "index") => void,
  basePath = "",
  restMayBeEmpty = false,
) {
  const inference = createRuntimeRouteInference(base, patterns, matches, basePath, restMayBeEmpty);
  let limited = false;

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
      type Candidate = { response: Response; endpoint: URL; isCollection: boolean };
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
        pending.set(request, {
          response,
          endpoint,
          isCollection: inference.isCollection(endpoint),
        });
      };
      const onFinished = (request: Request) => {
        const candidate = pending.get(request);
        if (!candidate) return;
        pending.delete(request);

        if (completed.length === maxResponses) {
          limited = true;
          const lowerPriority = candidate.isCollection
            ? completed.findIndex(({ isCollection }) => !isCollection)
            : -1;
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
        for (const { response, endpoint } of completed) {
          try {
            const body = await response.body();
            if (!withinSize(body.length)) continue;

            for (const url of inference.inferRoutes(endpoint, parseBody(body))) {
              add(url, "runtime");
            }
          } catch {
            // The frame can disappear before Chromium returns the completed body.
          }
        }
      };
    },
    async index(
      browser: Browser,
      options: BrowserContextOptions,
      timeout: number,
    ): Promise<string | undefined> {
      const context = await browser.newContext(options);
      try {
        const response = await context.request.get(
          new URL(`${basePath}/.well-known/screen-sheet.json`, base).href,
          {
            headers: { Accept: "application/json" },
            maxRedirects: 0,
            timeout,
          },
        );
        const headers = response.headers();

        if (!response.ok() || !jsonType.test(headers["content-type"] ?? "")) return;
        if (!withinSize(Number(headers["content-length"]))) return;

        const data = await response.body();

        if (!withinSize(data.length)) return;

        const urls = runtimeIndexUrls(parseBody(data));

        if (!urls) {
          return `Invalid runtime route index at ${response.url()}: expected a JSON object with a urls array.`;
        }

        for (const value of urls) {
          const url = inference.normalizeUrl(value);
          if (url) add(url, "index");
        }
      } catch {
        // The route index is optional. Browser discovery can still find runtime URLs.
      } finally {
        await context.close();
      }
    },
  };
}
