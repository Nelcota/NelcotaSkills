import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const htmlOutputs: Readonly<Record<string, string>> = {
  astro: "dist",
  nuxt: ".output/public",
  "@sveltejs/kit": ".svelte-kit/output/prerendered/pages",
};

type BuildSources = {
  frameworks: readonly string[];
  parameterized: readonly string[];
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
    const segments = stem === "index" ? parent : [...parent, stem];
    yield `/${segments.map(encodeURIComponent).join("/")}`;
  }
}

function readBuildPaths(root: string, framework: string, patterns: readonly string[]): Iterable<string> {
  if (framework === "next") return nextBuildPaths(root, patterns);

  const output = htmlOutputs[framework];
  if (output === undefined) return [];

  const directory = join(root, output);
  if (!statSync(directory, { throwIfNoEntry: false })?.isDirectory()) return [];
  return htmlBuildPaths(directory);
}

export function generatedRoutes(
  root: string,
  source: BuildSources,
  matches: (path: string) => boolean,
) {
  if (source.parameterized.length === 0) return { paths: [], warnings: [] };

  const paths = new Set<string>();
  const warnings: string[] = [];
  for (const framework of source.frameworks) {
    try {
      for (const candidate of readBuildPaths(root, framework, source.parameterized)) {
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
  };
}
