import { routeAdapters } from "./route-adapters.mts";

type BuildSources = {
  frameworks: readonly string[];
  parameterized: readonly string[];
};

export function generatedRoutes(
  root: string,
  source: BuildSources,
  matches: (path: string) => boolean,
) {
  if (source.parameterized.length === 0) return { paths: [], warnings: [] };

  const paths = new Set<string>();
  const warnings: string[] = [];
  for (const framework of source.frameworks) {
    const adapter = routeAdapters.get(framework);
    if (!adapter) continue;

    try {
      for (const candidate of adapter.readBuildPaths(root, source.parameterized)) {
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
