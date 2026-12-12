import { routePattern } from "./route-patterns.mts";
import { inApplication } from "./discovery.mts";

const urlFields = ["url", "href", "path", "permalink"];

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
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
    !/[/\\]/.test(text) &&
    !Array.from(text).some((character) => character.charCodeAt(0) < 32)
  )
    return encodeURIComponent(text);
}

export function createRuntimeRouteInference(
  base: URL,
  patterns: readonly string[],
  matches: (path: string) => boolean,
  basePath = "",
  restMayBeEmpty = false,
) {
  const collections = patterns.flatMap((pattern) => {
    // A SvelteKit matcher such as [id=integer] names the field before "=".
    const parameter = /^(\/.+)\/\[([\w-]+)(?:=\w+)?\]$/.exec(pattern);
    if (!parameter?.[1] || !parameter[2]) return [];
    return [{ scope: routePattern(parameter[1], restMayBeEmpty), name: parameter[2] }];
  });

  function normalizeUrl(value: unknown): string | undefined {
    if (typeof value !== "string" || !/^(?:\/(?!\/)|https?:\/\/)/i.test(value)) return;
    const url = URL.parse(value, base);
    if (
      !url ||
      url.origin !== base.origin ||
      url.username ||
      url.password ||
      !inApplication(url.pathname, basePath) ||
      !matches(url.pathname.slice(basePath.length) || "/")
    )
      return;
    return url.href;
  }

  function collectionScope(endpoint: URL) {
    // Match collection paths such as /api/products or /api/v1/teams/core/members to the page prefix.
    const pathname = inApplication(endpoint.pathname, basePath)
      ? endpoint.pathname.slice(basePath.length)
      : endpoint.pathname;
    const scope = pathname.replace(/^\/api(?:\/v\d+)?(?=\/)/, "").replace(/\/$/, "");
    let decoded: string;
    try {
      decoded = decodeURI(scope);
    } catch {
      return;
    }
    const matching = collections.filter(({ scope }) => scope.test(decoded));
    if (matching.length) return { path: scope, key: decoded.split("/").at(-1) ?? "", matching };
  }

  function inferRoutes(endpoint: URL, payload: unknown): string[] {
    const urls = new Set<string>();

    function collect(value: unknown): boolean {
      const url = normalizeUrl(value);
      if (!url) return false;

      urls.add(url);
      return true;
    }

    for (const item of records(payload)) {
      for (const field of urlFields) {
        collect(item[field]);
      }
    }

    const scope = collectionScope(endpoint);
    if (!scope) return [...urls];

    for (const collection of scope.matching) {
      for (const item of collectionRows(payload, scope.key)) {
        if (urlFields.some((field) => collect(item[field]))) continue;

        const value = parameterSegment(item[collection.name]);
        if (value) collect(`${basePath}${scope.path}/${value}`);
      }
    }

    return [...urls];
  }

  return {
    inferRoutes,
    normalizeUrl,
    isCollection: (endpoint: URL) => collectionScope(endpoint) !== undefined,
  };
}

export function runtimeIndexUrls(value: unknown): unknown[] | undefined {
  if (record(value) && Array.isArray(value.urls)) return value.urls;
}
