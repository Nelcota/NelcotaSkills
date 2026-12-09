import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const htmlOutputs: Readonly<Record<string, string>> = {
  astro: "dist",
  nuxt: ".output/public",
  "@sveltejs/kit": ".svelte-kit/output/prerendered/pages",
};

type SourceRoutes = { frameworks: string[]; paths: string[]; parameterized: string[] };

function concretePath(path: string) {
  if (!/^\/(?!\/)/.test(path) || /[\\?#]/.test(path)) return;
  try {
    const decoded = decodeURI(path);
    if (/[\[\]\\]/.test(decoded)) return;
    return decoded.replace(/\/$/, "") || "/";
  } catch {
    return;
  }
}

export function routePattern(path: string) {
  const segments = path.slice(1).split("/");
  const expression = segments.map((segment) => {
    if (/^\[\[\.\.\..+\]\]$/.test(segment)) return "(?:/.+)?";
    if (/^\[\[.+\]\]$/.test(segment)) return "(?:/[^/]+)?";
    if (/^\[\.\.\..+\]$/.test(segment)) return "/.+";

    const tokens = segment.split(/(\[\[[^\]]+\]\]|\[[^\]]+\])/);
    return (
      "/" +
      tokens
        .map((token, index) => {
          if (index % 2 === 0) return RegExp.escape(token);
          return token.startsWith("[[") ? "[^/]*" : "[^/]+";
        })
        .join("")
    );
  });
  return new RegExp(`^${expression.join("")}/?$`);
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function nextBuildPaths(root: string, patterns: string[]) {
  const manifest = join(root, ".next", "prerender-manifest.json");
  if (!existsSync(manifest)) return [];

  const value: unknown = JSON.parse(readFileSync(manifest, "utf8"));
  if (!record(value) || !record(value.routes)) {
    throw new Error(`Invalid Next.js prerender manifest: ${manifest}`);
  }

  const parameterized = new Set(patterns);
  return Object.entries(value.routes).flatMap(([path, route]) =>
    record(route) && typeof route.srcRoute === "string" && parameterized.has(route.srcRoute)
      ? [path]
      : [],
  );
}

function* htmlBuildPaths(directory: string, parent: string[] = []): Generator<string> {
  for (const entry of readdirSync(join(directory, ...parent), { withFileTypes: true })) {
    if (entry.name.startsWith(".") || entry.name.startsWith("_")) continue;
    if (entry.isDirectory()) yield* htmlBuildPaths(directory, [...parent, entry.name]);
    if (!entry.isFile() || !entry.name.endsWith(".html")) continue;

    const stem = entry.name.slice(0, -5);
    const segments = stem === "index" ? parent : [...parent, stem];
    yield `/${segments.map(encodeURIComponent).join("/")}`;
  }
}

export function generatedRoutes(root: string, source: SourceRoutes) {
  const patterns = source.parameterized.map((pattern) => ({
    pattern,
    matcher: routePattern(pattern),
  }));
  const staticPaths = new Set(source.paths.map(concretePath));
  const dynamicPath = (path: string) => {
    const value = concretePath(path);
    return value && !staticPaths.has(value) ? value : undefined;
  };
  const matches = (candidate: string) => {
    const path = dynamicPath(candidate);
    return path !== undefined && patterns.some(({ matcher }) => matcher.test(path));
  };

  const paths = new Set<string>();
  const warnings: string[] = [];
  for (const framework of patterns.length ? source.frameworks : []) {
    try {
      const output = htmlOutputs[framework];
      const directory = output && join(root, output);
      const candidates =
        framework === "next"
          ? nextBuildPaths(root, source.parameterized)
          : directory && statSync(directory, { throwIfNoEntry: false })?.isDirectory()
            ? htmlBuildPaths(directory)
            : [];

      for (const candidate of candidates) {
        if (matches(candidate)) paths.add(candidate);
      }
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      warnings.push(`Could not read ${framework} build routes: ${detail}`);
    }
  }

  return {
    paths: [...paths].sort(),
    warnings,
    matches,
    unmatched(captured: string[]) {
      const paths = captured.map(dynamicPath).filter((path) => path !== undefined);
      return patterns
        .filter(({ matcher }) => !paths.some((path) => matcher.test(path)))
        .map(({ pattern }) => pattern);
    },
  };
}
