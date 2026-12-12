import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

export type Convention = {
  roots: string[];
  page: RegExp;
  directoryPage?: boolean;
  groups?: boolean;
  skipDirectory?: RegExp;
  skipPage?: RegExp;
};

type RouteAdapter = {
  conventions: readonly Convention[];
  readBuildPaths: (root: string, patterns: readonly string[]) => Iterable<string>;
  normalizeSegment?: (segment: string) => string;
  restMayBeEmpty?: boolean;
  resolveAmbiguity?: (candidates: readonly string[]) => string | undefined;
};

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function nextBuildPaths(root: string, patterns: readonly string[]) {
  const manifest = join(root, ".next", "prerender-manifest.json");
  if (!existsSync(manifest)) return [];

  const value: unknown = JSON.parse(readFileSync(manifest, "utf8"));
  if (!record(value) || !record(value.routes)) {
    throw new Error(`Invalid Next.js prerender manifest: ${manifest}`);
  }

  const parameterized = new Set(patterns);
  return Object.entries(value.routes).flatMap(([path, route]) => {
    if (!record(route) || typeof route.srcRoute !== "string") return [];
    if (!parameterized.has(route.srcRoute)) return [];
    return [path];
  });
}

function* htmlBuildPaths(directory: string, parent: string[] = []): Generator<string> {
  for (const entry of readdirSync(join(directory, ...parent), { withFileTypes: true })) {
    if (entry.name.startsWith(".") || entry.name.startsWith("_")) continue;
    if (entry.isDirectory()) yield* htmlBuildPaths(directory, [...parent, entry.name]);
    if (!entry.isFile() || !entry.name.endsWith(".html")) continue;

    const stem = entry.name.slice(0, -5);
    // Hosts serve these root files as error and fallback pages, not as routes.
    if (!parent.length && /^(?:200|404|500)$/.test(stem)) continue;
    const segments = stem === "index" ? parent : [...parent, stem];
    yield `/${segments.map(encodeURIComponent).join("/")}`;
  }
}

function readHtmlBuild(output: string): RouteAdapter["readBuildPaths"] {
  return (root) => {
    const directory = join(root, output);
    return statSync(directory, { throwIfNoEntry: false })?.isDirectory() ? htmlBuildPaths(directory) : [];
  };
}

function nextPriority(pattern: string): number[] | undefined {
  const ranks = pattern.slice(1).split("/").map((segment) => {
    if (/^\[\[\.\.\..+\]\]$/.test(segment)) return 3;
    if (/^\[\.\.\..+\]$/.test(segment)) return 2;
    if (/^\[[^\[\]]+\]$/.test(segment)) return 1;
    if (!/[\[\]]/.test(segment)) return 0;
  });
  if (ranks.every((rank) => rank !== undefined)) return ranks;
}

function comparePriority(a: number[], b: number[]): number {
  for (let index = 0; index < Math.min(a.length, b.length); index++) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0);
    if (difference) return difference;
  }
  return a.length - b.length;
}

function resolveNextAmbiguity(candidates: readonly string[]): string | undefined {
  const ranked = candidates.map((pattern) => ({ pattern, priority: nextPriority(pattern) }));
  if (!ranked.every((candidate): candidate is { pattern: string; priority: number[] } =>
    candidate.priority !== undefined)) return;

  const [first, second] = ranked.toSorted((a, b) => comparePriority(a.priority, b.priority));
  if (first && second && comparePriority(first.priority, second.priority) < 0) return first.pattern;
}

export const routeAdapters: ReadonlyMap<string, RouteAdapter> = new Map<string, RouteAdapter>([
  ["next", {
    conventions: [
      {
        roots: ["app", "src/app"],
        page: /^page\.(?:[jt]sx?|mdx)$/,
        directoryPage: true,
        groups: true,
        skipDirectory: /^(?:_|@|\(\.{1,3}\))/,
      },
      {
        roots: ["pages", "src/pages"],
        page: /\.(?:[jt]sx?|mdx)$/,
        skipPage: /^(?:api\/|(?:_app|_document|_error|404|500)$)/,
      },
    ],
    normalizeSegment: (segment) => segment.replace(/^%5f/i, "_"),
    readBuildPaths: nextBuildPaths,
    resolveAmbiguity: resolveNextAmbiguity,
  }],
  ["@sveltejs/kit", {
    conventions: [{ roots: ["src/routes"], page: /^\+page(?:@[^.]*)?\.svelte$/, directoryPage: true, groups: true }],
    restMayBeEmpty: true,
    readBuildPaths: readHtmlBuild(".svelte-kit/output/prerendered/pages"),
  }],
  ["nuxt", {
    conventions: [{ roots: ["app/pages", "pages"], page: /\.(?:vue|jsx?|mjs|tsx?)$/, groups: true }],
    restMayBeEmpty: true,
    readBuildPaths: readHtmlBuild(".output/public"),
  }],
  ["astro", {
    conventions: [{
      roots: ["src/pages"],
      page: /\.(?:astro|html|md|mdx)$/,
      skipDirectory: /^_/,
      skipPage: /^(?:_|.*\/_|(?:404|500)$)/,
    }],
    restMayBeEmpty: true,
    readBuildPaths: readHtmlBuild("dist"),
  }],
]);
