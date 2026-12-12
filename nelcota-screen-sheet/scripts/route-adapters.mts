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
    return statSync(directory, { throwIfNoEntry: false })?.isDirectory()
      ? htmlBuildPaths(directory)
      : [];
  };
}

type Precedence = {
  // SvelteKit ranks [id=integer] above [id].
  matchers?: boolean;
  // SvelteKit and Nuxt accept an optional [[name]] segment.
  optionalParameters?: boolean;
  // Astro and Nuxt prefer the longer of two routes that tie on their shared segments,
  // unless it is one segment longer and ends in a segment that can match nothing.
  longerFirst?: boolean;
};

// Per segment: static, matched parameter, parameter, optional parameter, rest, optional rest.
function segmentRank(segment: string, precedence: Precedence): number | undefined {
  if (/^\[\[\.\.\.[^[\]]+\]\]$/.test(segment)) return 5;
  if (/^\[\.\.\.[^[\]]+\]$/.test(segment)) return 4;
  if (/^\[\[[^[\]]+\]\]$/.test(segment)) return precedence.optionalParameters ? 3 : undefined;
  if (precedence.matchers && /^\[[^[\]=]+=[^[\]=]+\]$/.test(segment)) return 1;
  if (/^\[[^[\]]+\]$/.test(segment)) return 2;
  if (!/[[\]]/.test(segment)) return 0;
}

function comparePriority(a: number[], b: number[], longerFirst = false): number {
  for (let index = 0; index < Math.min(a.length, b.length); index++) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0);
    if (difference) return difference;
  }
  if (!longerFirst || a.length === b.length) return a.length - b.length;

  const [shorter, longer] = a.length < b.length ? [a, b] : [b, a];
  const shorterFirst = longer.length - shorter.length === 1 && (longer.at(-1) ?? 0) >= 3;
  return (a === shorter) === shorterFirst ? -1 : 1;
}

function precedenceResolver(precedence: Precedence = {}) {
  return (candidates: readonly string[]): string | undefined => {
    const ranked = candidates.map((pattern) => {
      const ranks = pattern
        .slice(1)
        .split("/")
        .map((segment) => segmentRank(segment, precedence));
      return { pattern, priority: ranks.every((rank) => rank !== undefined) ? ranks : undefined };
    });
    if (
      !ranked.every(
        (candidate): candidate is { pattern: string; priority: number[] } =>
          candidate.priority !== undefined,
      )
    )
      return;

    const compare = (a: number[], b: number[]) => comparePriority(a, b, precedence.longerFirst);
    const [first, second] = ranked.toSorted((a, b) => compare(a.priority, b.priority));
    if (first && second && compare(first.priority, second.priority) < 0) return first.pattern;
  };
}

export const routeAdapters: ReadonlyMap<string, RouteAdapter> = new Map<string, RouteAdapter>([
  [
    "next",
    {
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
      resolveAmbiguity: precedenceResolver(),
    },
  ],
  [
    "@sveltejs/kit",
    {
      conventions: [
        {
          roots: ["src/routes"],
          page: /^\+page(?:@[^.]*)?\.svelte$/,
          directoryPage: true,
          groups: true,
        },
      ],
      restMayBeEmpty: true,
      resolveAmbiguity: precedenceResolver({ matchers: true, optionalParameters: true }),
      readBuildPaths: readHtmlBuild(".svelte-kit/output/prerendered/pages"),
    },
  ],
  [
    "nuxt",
    {
      conventions: [
        { roots: ["app/pages", "pages"], page: /\.(?:vue|jsx?|mjs|tsx?)$/, groups: true },
      ],
      restMayBeEmpty: true,
      resolveAmbiguity: precedenceResolver({ optionalParameters: true, longerFirst: true }),
      readBuildPaths: readHtmlBuild(".output/public"),
    },
  ],
  [
    "astro",
    {
      conventions: [
        {
          roots: ["src/pages"],
          page: /\.(?:astro|html|md|mdx)$/,
          skipDirectory: /^_/,
          skipPage: /^(?:_|.*\/_|(?:404|500)$)/,
        },
      ],
      restMayBeEmpty: true,
      resolveAmbiguity: precedenceResolver({ longerFirst: true }),
      readBuildPaths: readHtmlBuild("dist"),
    },
  ],
]);
