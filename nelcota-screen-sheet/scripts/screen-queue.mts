import type { Browser, Page } from "playwright";
import type { CaptureHooks, Shot } from "./capture.mts";
import type { ScreenOrigin } from "./coverage.mts";
import { meetsCaptureExpectation } from "./coverage.mts";
import { discoveryBasePath, inApplication, screenUrl, sitemapScreens } from "./discovery.mts";
import { generatedRoutes } from "./generated-routes.mts";
import { screenSlug } from "./plan.mts";
import type { Plan, Screen } from "./plan.mts";
import { createRouteMatcher } from "./route-patterns.mts";
import { runtimeRoutes } from "./runtime-routes.mts";
import { sourceRoutes } from "./source-routes.mts";

export type DiscoveryReport = {
  added: number;
  limitReached: boolean;
  warnings: string[];
  source?: {
    frameworks: string[];
    added: number;
    parameterized: string[];
    generated: number;
    runtime: number;
    unresolved: string[];
    ambiguous?: { path: string; patterns: string[] }[];
  };
};

type ScreenQueue = {
  screens: Screen[];
  origins: (shot: Shot) => ScreenOrigin[];
  hooks?: CaptureHooks;
  report?: (shots: Shot[]) => DiscoveryReport;
};

type ProjectRoot = { path: string; explicitlySet: boolean };

type DiscoverySources = {
  source: ReturnType<typeof sourceRoutes>;
  generated: ReturnType<typeof generatedRoutes>;
  matcher: ReturnType<typeof createRouteMatcher>;
  reportSource: boolean;
};

export function readDiscoverySources(
  plan: Plan,
  base: URL,
  projectRoot: ProjectRoot,
): DiscoverySources | undefined {
  if (!plan.discover || base.protocol === "file:") return;

  const source = sourceRoutes(projectRoot.path);
  const framework = source.frameworks.length === 1 ? source.frameworks[0] : undefined;
  const matcher = createRouteMatcher(source.paths, source.parameterized, framework);

  return {
    source,
    generated: generatedRoutes(projectRoot.path, source, matcher.matches),
    matcher,
    reportSource: source.frameworks.length > 0 || projectRoot.explicitlySet,
  };
}

function capturedPaths(shots: Shot[], base: URL, basePath: string): string[] {
  return shots.flatMap((shot) => {
    if (!meetsCaptureExpectation(shot) || shot.httpStatus == null || shot.httpStatus >= 400) return [];
    const destination = new URL(shot.finalUrl ?? shot.url);
    return destination.origin === base.origin && inApplication(destination.pathname, basePath)
      ? [destination.pathname.slice(basePath.length) || "/"]
      : [];
  });
}

export async function prepareScreens(
  browser: Browser,
  plan: Plan,
  base: URL,
  sources: DiscoverySources | undefined,
): Promise<ScreenQueue> {
  const screens = [...plan.screens];
  const explicit = new Map(screens.map((screen) => [screen.label, screen]));
  const discoveredOrigins = new Map<string, Set<ScreenOrigin>>();
  const basePath = discoveryBasePath(base, plan.basePath);
  const discoverUrl = (value: string) => screenUrl(value, base, basePath, plan.ignoreQueryParams);

  function origins(shot: Shot): ScreenOrigin[] {
    const planned = explicit.get(shot.screen);
    if (planned?.click) return ["plan"];

    const url = discoverUrl(shot.url);
    const found = url && discoveredOrigins.get(url.href);
    return [...(planned ? ["plan"] as const : []), ...(found ?? [])];
  }

  if (!plan.discover) {
    return { screens, origins };
  }

  const discovery: DiscoveryReport = { added: 0, limitReached: false, warnings: [] };
  const usedSlugs = new Set(screens.map(({ label }) => screenSlug(label)));

  for (const screen of screens) {
    if (screen.click) continue;

    const url = discoverUrl(screen.path);
    if (url) discoveredOrigins.set(url.href, new Set());
  }

  function add(location: string, origin: ScreenOrigin): boolean {
    const url = discoverUrl(location);
    if (!url) return false;

    const previousOrigins = discoveredOrigins.get(url.href);
    if (previousOrigins) {
      previousOrigins.add(origin);
      return false;
    }

    if (discovery.added >= plan.maxDiscoveredScreens) {
      discovery.limitReached = true;
      return false;
    }

    discoveredOrigins.set(url.href, new Set([origin]));

    const name = `Route ${url.pathname}${url.search}${url.hash}`;
    let label = name;

    for (let copy = 2; usedSlugs.has(screenSlug(label)); copy++) {
      label = `${name} (${copy})`;
    }

    usedSlugs.add(screenSlug(label));
    screens.push({ label, path: url.href });
    discovery.added++;

    return true;
  }

  async function onLinks(page: Page): Promise<void> {
    if (!discoverUrl(page.url())) return;

    const links = await page
      .locator("a[href]:not([download]), area[href]")
      .evaluateAll((elements) =>
        elements.flatMap((element) => {
          if (element instanceof HTMLAnchorElement || element instanceof HTMLAreaElement) {
            return [element.href];
          }

          return [];
        }),
      );

    for (const link of links) {
      add(link, "link");
    }
  }

  const entry = inApplication(base.pathname, basePath) ? base.href : `${basePath}/`;
  add(entry, "entry");

  for (const screen of plan.screens) {
    if (screen.click) add(screen.path, "plan");
  }

  await sitemapScreens(browser, plan.context, base, basePath, (url) => add(url, "sitemap"), discovery.warnings);

  if (sources?.reportSource) {
    const { source, generated } = sources;
    const beforeSource = discovery.added;

    for (const path of source.paths) {
      add(`${basePath}${path}`, "source");
    }

    const beforeGenerated = discovery.added;

    for (const path of generated.paths) {
      add(`${basePath}${path}`, "build");
    }

    discovery.warnings.push(...generated.warnings);
    discovery.source = {
      frameworks: source.frameworks,
      added: discovery.added - beforeSource,
      parameterized: source.parameterized,
      generated: discovery.added - beforeGenerated,
      runtime: 0,
      unresolved: [],
    };
  }

  const patterns = sources?.source.parameterized ?? [];
  const runtime =
    sources && patterns.length
      ? runtimeRoutes(base, patterns, sources.matcher.matches, (url, origin) => {
          if (add(url, origin) && discovery.source) discovery.source.runtime++;
        }, basePath)
      : undefined;

  const indexWarning = await runtime?.index(browser, plan.context);

  if (indexWarning) discovery.warnings.push(indexWarning);

  function report(shots: Shot[]): DiscoveryReport {
    if (runtime?.limited) {
      discovery.warnings.push(
        "Runtime discovery skipped JSON responses at its response count or size limit.",
      );
    }

    if (discovery.source && sources) {
      const { unresolved, ambiguous } = sources.matcher.coverage(capturedPaths(shots, base, basePath));
      discovery.source.unresolved = unresolved;
      if (ambiguous.length) discovery.source.ambiguous = ambiguous.map(({ path, patterns }) => ({
        path: `${basePath}${path}`, patterns,
      }));
    }

    return discovery;
  }

  return { screens, origins, hooks: { onLinks, observeRuntime: runtime?.observe }, report };
}
